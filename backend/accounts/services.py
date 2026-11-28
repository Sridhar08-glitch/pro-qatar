"""Authentication and account business rules."""
from __future__ import annotations

import datetime as dt
import secrets

import pyotp
from django.conf import settings
from django.contrib.auth import password_validation
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework_simplejwt.tokens import RefreshToken

from audit.services import log as audit
from core.errors import APIError
from core.utils import client_ip, normalise_phone

from .models import Invitation, Membership, OneTimeCode, User, UserSession

MAX_FAILED = 5
LOCK_MINUTES = 15


# ----------------------------------------------------------------------------- tokens / sessions
def start_session(user: User, request=None) -> dict:
    session = UserSession.objects.create(
        user=user,
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:300] if request is not None else ""),
        ip=client_ip(request),
    )
    refresh = RefreshToken.for_user(user)
    refresh["sid"] = session.sid
    user.failed_logins = 0
    user.locked_until = None
    user.last_login_ip = client_ip(request)
    user.save(update_fields=["failed_logins", "locked_until", "last_login_ip"])
    return {"access": str(refresh.access_token), "refresh": str(refresh), "session_id": session.sid}


def revoke_session(session: UserSession) -> None:
    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken

    session.revoked_at = timezone.now()
    session.save(update_fields=["revoked_at"])
    # blacklist outstanding refresh tokens of this device
    for token in OutstandingToken.objects.filter(user=session.user):
        try:
            if RefreshToken(token.token).get("sid") == session.sid:
                BlacklistedToken.objects.get_or_create(token=token)
        except Exception:
            continue


# ----------------------------------------------------------------------------- password login
def check_credentials(identifier: str, password: str, request=None) -> User:
    user = User.objects.get_by_identifier(identifier)
    generic = APIError("invalid_credentials", _("The e-mail/phone or password is not correct."), 401)
    if user is None:
        raise generic
    if user.locked_until and user.locked_until > timezone.now():
        raise APIError("account_locked", _("Too many failed attempts. Try again later."), 423)
    if not user.is_active or not user.check_password(password):
        user.failed_logins += 1
        if user.failed_logins >= MAX_FAILED:
            user.locked_until = timezone.now() + dt.timedelta(minutes=LOCK_MINUTES)
            user.failed_logins = 0
            audit("auth.locked", actor=user, obj=user, request=request)
        user.save(update_fields=["failed_logins", "locked_until"])
        raise generic
    return user


def mfa_methods(user: User) -> list[str]:
    methods = []
    if user.totp_enabled:
        methods.append("totp")
    if user.login_otp_enabled:
        methods.append(user.login_otp_channel)
    return methods


def create_code(user: User, purpose: str, channel: str = "email", ttl: int | None = None) -> tuple[OneTimeCode, str]:
    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge = secrets.token_urlsafe(24)
    row = OneTimeCode.objects.create(
        user=user, purpose=purpose, channel=channel, challenge=challenge,
        code_hash=OneTimeCode.hash_code(challenge, code),
        expires_at=timezone.now() + dt.timedelta(seconds=ttl or settings.LOGIN_OTP_TTL_SECONDS),
    )
    return row, code


def send_code(user: User, purpose: str, channel: str = "email") -> OneTimeCode:
    from notifications.services import send_message

    row, code = create_code(user, purpose, channel)
    template = {"login": "login_code", "verify_email": "verify_email", "verify_phone": "verify_email", "reset": "reset_password"}[purpose]
    send_message(user, channel if channel in ("email", "sms", "whatsapp") else "email", template, code=code, minutes=settings.LOGIN_OTP_TTL_SECONDS // 60)
    return row


def verify_code(challenge: str, code: str, purpose: str) -> OneTimeCode:
    row = OneTimeCode.objects.filter(challenge=challenge, purpose=purpose, used_at__isnull=True).select_related("user").first()
    invalid = APIError("invalid_code", _("The code is not correct or has expired."), 400)
    if row is None or row.expires_at < timezone.now() or row.attempts >= settings.OTP_MAX_ATTEMPTS:
        raise invalid
    if OneTimeCode.hash_code(challenge, code.strip()) != row.code_hash:
        row.attempts += 1
        row.save(update_fields=["attempts"])
        raise invalid
    row.used_at = timezone.now()
    row.save(update_fields=["used_at"])
    return row


def verify_totp(user: User, code: str) -> bool:
    return bool(user.totp_secret) and pyotp.TOTP(user.totp_secret).verify(code.strip(), valid_window=1)


# ----------------------------------------------------------------------------- sign-up
def _check_password(password: str, user: User | None = None) -> None:
    try:
        password_validation.validate_password(password, user)
    except Exception as exc:
        raise APIError("weak_password", _("This password is too weak."), 400, {"password": list(getattr(exc, "messages", [str(exc)]))})


def _ensure_unique(email: str | None, phone: str | None) -> None:
    fields = {}
    if email and User.objects.filter(email__iexact=email).exists():
        fields["email"] = [_("An account with this e-mail already exists.")]
    if phone and User.objects.filter(phone=phone).exists():
        fields["phone"] = [_("An account with this phone number already exists.")]
    if fields:
        raise APIError("account_exists", _("An account with these details already exists."), 409, fields)


@transaction.atomic
def register_company(data: dict, request=None) -> tuple[User, "Company"]:
    from billing.services import ensure_wallet
    from clients.models import Company
    from partners.services import attach_referral

    email = (data.get("email") or "").lower() or None
    phone = normalise_phone(data.get("phone"))
    _ensure_unique(email, phone)
    _check_password(data["password"])
    user = User.objects.create_user(email=email, phone=phone, password=data["password"], full_name=data["full_name"],
                                    full_name_ar=data.get("full_name_ar", ""), language=data.get("language", "en"))
    company = Company.objects.create(
        name=data["company_name"], name_ar=data.get("company_name_ar", ""), cr_no=data.get("cr_no", ""),
        contact_name=user.full_name, contact_email=email or "", contact_phone=phone or "", city=data.get("city", ""),
    )
    Membership.objects.create(user=user, company=company, role="owner")
    ensure_wallet(company=company)
    if data.get("partner_code"):
        attach_referral(data["partner_code"], company=company)
    audit("company.registered", actor=user, obj=company, request=request)
    if email:
        send_code(user, "verify_email")
    return user, company


@transaction.atomic
def register_individual(data: dict, request=None) -> User:
    from billing.services import ensure_wallet
    from clients.models import Individual
    from partners.services import attach_referral

    email = (data.get("email") or "").lower() or None
    phone = normalise_phone(data.get("phone"))
    _ensure_unique(email, phone)
    _check_password(data["password"])
    user = User.objects.create_user(email=email, phone=phone, password=data["password"], full_name=data["full_name"],
                                    full_name_ar=data.get("full_name_ar", ""), language=data.get("language", "en"))
    individual = Individual.objects.create(user=user, name=user.full_name, name_ar=user.full_name_ar, phone=phone or "", email=email or "",
                                           qid_number=data.get("qid_number", ""), nationality=data.get("nationality", ""), city=data.get("city", ""))
    ensure_wallet(individual=individual)
    if data.get("partner_code"):
        attach_referral(data["partner_code"], individual=individual)
    audit("individual.registered", actor=user, obj=individual, request=request)
    if email:
        send_code(user, "verify_email")
    return user


# ----------------------------------------------------------------------------- password
def change_password(user: User, old: str, new: str, request=None) -> None:
    if not user.check_password(old):
        raise APIError("invalid_credentials", _("The current password is not correct."), 400, {"old_password": [_("Incorrect password.")]})
    _check_password(new, user)
    user.set_password(new)
    user.save(update_fields=["password"])
    audit("auth.password_changed", actor=user, obj=user, request=request)


def reset_password(challenge: str, code: str, new_password: str, request=None) -> User:
    row = verify_code(challenge, code, "reset")
    user = row.user
    _check_password(new_password, user)
    user.set_password(new_password)
    user.failed_logins = 0
    user.locked_until = None
    user.save(update_fields=["password", "failed_logins", "locked_until"])
    for session in user.sessions.filter(revoked_at__isnull=True):
        revoke_session(session)
    audit("auth.password_reset", actor=user, obj=user, request=request)
    return user


# ----------------------------------------------------------------------------- 2FA
def totp_setup(user: User) -> dict:
    secret = pyotp.random_base32()
    user.totp_secret = secret
    user.totp_enabled = False
    user.save(update_fields=["totp_secret", "totp_enabled"])
    uri = pyotp.TOTP(secret).provisioning_uri(name=user.email or user.phone, issuer_name="ProQatar")
    return {"secret": secret, "otpauth_uri": uri}


def totp_enable(user: User, code: str, request=None) -> None:
    if not verify_totp(user, code):
        raise APIError("invalid_code", _("The code is not correct or has expired."), 400)
    user.totp_enabled = True
    user.save(update_fields=["totp_enabled"])
    audit("auth.2fa_enabled", actor=user, obj=user, request=request)


def totp_disable(user: User, password: str, request=None) -> None:
    if not user.check_password(password):
        raise APIError("invalid_credentials", _("The current password is not correct."), 400)
    if user.kind == "staff" and user.staff_role == "admin":
        pass  # admins may disable their own 2FA but it is audited
    user.totp_enabled = False
    user.totp_secret = ""
    user.save(update_fields=["totp_enabled", "totp_secret"])
    audit("auth.2fa_disabled", actor=user, obj=user, request=request)


# ----------------------------------------------------------------------------- invitations
def invite(company, email: str, role: str, invited_by: User, request=None) -> Invitation:
    from notifications.services import render_template
    from notifications.providers import ADAPTERS

    if Membership.objects.filter(company=company, user__email__iexact=email, is_active=True).exists():
        raise APIError("already_member", _("This person is already a member of the company."), 409)
    invitation, token = Invitation.issue(company, email, role, invited_by)
    link = f"{settings.FRONTEND_BASE_URL}/client.html#/accept-invite?token={token}"
    subject, body = render_template("invitation", invited_by.language, "email", company=company.name, inviter=invited_by.full_name, role=role, link=link)
    ADAPTERS["email"].send(email, subject, body, user=invited_by, template_key="invitation")
    audit("team.invited", actor=invited_by, obj=invitation, company=company, request=request, email=email, role=role)
    invitation.plain_token = token  # for tests/dev only; never serialized
    return invitation


@transaction.atomic
def accept_invitation(token: str, data: dict, request=None) -> User:
    invitation = Invitation.find(token)
    if invitation is None:
        raise APIError("invalid_invitation", _("This invitation is invalid or has expired."), 400)
    user = User.objects.filter(email__iexact=invitation.email).first()
    if user is None:
        _check_password(data.get("password", ""))
        user = User.objects.create_user(email=invitation.email, password=data["password"], full_name=data.get("full_name") or invitation.email.split("@")[0],
                                        language=data.get("language", "en"), email_verified_at=timezone.now())
    elif not user.check_password(data.get("password", "")):
        raise APIError("invalid_credentials", _("The e-mail/phone or password is not correct."), 401)
    Membership.objects.update_or_create(user=user, company=invitation.company, defaults={"role": invitation.role, "is_active": True})
    invitation.accepted_at = timezone.now()
    invitation.save(update_fields=["accepted_at"])
    audit("team.joined", actor=user, obj=invitation, company=invitation.company, request=request, role=invitation.role)
    return user
