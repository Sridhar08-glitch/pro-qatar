from __future__ import annotations

import datetime as dt
import hashlib
import secrets

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from core.models import TimeStamped
from core.utils import normalise_phone

from .rbac import CLIENT_ROLES, STAFF_ROLES


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, phone, password, **extra):
        if not email and not phone:
            raise ValueError("An e-mail or a phone number is required.")
        email = self.normalize_email(email).lower() if email else None
        user = self.model(email=email, phone=normalise_phone(phone), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email=None, phone=None, password=None, **extra):
        extra.setdefault("kind", User.CLIENT)
        return self._create(email, phone, password, **extra)

    def create_staff(self, email, password, staff_role="officer", **extra):
        extra.update(kind=User.STAFF, staff_role=staff_role, is_staff=True, email_verified_at=timezone.now())
        return self._create(email, extra.pop("phone", None), password, **extra)

    def create_superuser(self, email, password=None, **extra):
        return self.create_staff(email, password, staff_role="admin", **extra)

    def get_by_identifier(self, identifier: str):
        identifier = (identifier or "").strip()
        if "@" in identifier:
            return self.filter(email__iexact=identifier).first()
        phone = normalise_phone(identifier)
        return self.filter(phone=phone).first() if phone else None


class User(AbstractBaseUser, TimeStamped):
    CLIENT, STAFF = "client", "staff"
    KINDS = [(CLIENT, _("Client")), (STAFF, _("Staff"))]

    email = models.EmailField(unique=True, null=True, blank=True)
    phone = models.CharField(max_length=24, unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=160)
    full_name_ar = models.CharField(max_length=160, blank=True)
    kind = models.CharField(max_length=10, choices=KINDS, default=CLIENT, db_index=True)
    staff_role = models.CharField(max_length=20, choices=[(r, r) for r in STAFF_ROLES], blank=True)
    language = models.CharField(max_length=2, choices=[("en", "English"), ("ar", "Arabic")], default="en")
    avatar_hue = models.PositiveSmallIntegerField(default=340)
    title_en = models.CharField(max_length=120, blank=True)
    title_ar = models.CharField(max_length=120, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    phone_verified_at = models.DateTimeField(null=True, blank=True)
    login_otp_enabled = models.BooleanField(default=False)
    login_otp_channel = models.CharField(max_length=10, default="email", choices=[("email", "email"), ("sms", "sms"), ("whatsapp", "whatsapp")])
    totp_secret = models.CharField(max_length=64, blank=True)
    totp_enabled = models.BooleanField(default=False)
    failed_logins = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_login_ip = models.GenericIPAddressField(null=True, blank=True)
    is_demo = models.BooleanField(default=False, db_index=True)
    capacity = models.PositiveSmallIntegerField(default=40, help_text="staff: open requests an officer can carry")

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []
    objects = UserManager()

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(email__isnull=False) | Q(phone__isnull=False), name="user_has_email_or_phone"),
        ]

    def __str__(self) -> str:
        return self.full_name or self.email or self.phone or f"user-{self.pk}"

    @property
    def is_staff_user(self) -> bool:
        return self.kind == self.STAFF

    def has_perm(self, perm, obj=None):  # Django admin hook (not used)
        return self.is_active and self.is_staff and self.staff_role == "admin"

    def has_module_perms(self, app_label):
        return self.has_perm(app_label)

    @property
    def initials(self) -> str:
        parts = (self.full_name or "?").split()
        return "".join(p[0] for p in parts[:2]).upper()

    def display_name(self, lang: str = "en") -> str:
        return (self.full_name_ar if lang == "ar" and self.full_name_ar else self.full_name)


class Membership(TimeStamped):
    """A user belongs to a company with one role (per-company permissions)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    company = models.ForeignKey("clients.Company", on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=12, choices=[(r, r) for r in CLIENT_ROLES])
    is_active = models.BooleanField(default=True)
    employee = models.ForeignKey("clients.Employee", null=True, blank=True, on_delete=models.SET_NULL, related_name="memberships")

    class Meta:
        unique_together = [("user", "company")]

    def __str__(self) -> str:
        return f"{self.user} @ {self.company_id} ({self.role})"


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class Invitation(TimeStamped):
    """E-mail invitation to join a company. Only a hash of the token is stored."""

    company = models.ForeignKey("clients.Company", on_delete=models.CASCADE, related_name="invitations")
    email = models.EmailField()
    role = models.CharField(max_length=12, choices=[(r, r) for r in CLIENT_ROLES if r != "owner"])
    token_hash = models.CharField(max_length=64, unique=True)
    invited_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    @classmethod
    def issue(cls, company, email, role, invited_by, days: int = 7):
        token = secrets.token_urlsafe(32)
        inv = cls.objects.create(company=company, email=email.lower(), role=role, token_hash=_hash(token), invited_by=invited_by,
                                 expires_at=timezone.now() + dt.timedelta(days=days))
        return inv, token

    @classmethod
    def find(cls, token: str):
        return cls.objects.filter(token_hash=_hash(token), accepted_at__isnull=True, revoked_at__isnull=True,
                                  expires_at__gt=timezone.now()).select_related("company").first()


class OneTimeCode(TimeStamped):
    """Short numeric codes: login OTP, e-mail/phone verification, password reset."""

    PURPOSES = [("login", "login"), ("mfa", "mfa"), ("verify_email", "verify_email"), ("verify_phone", "verify_phone"), ("reset", "reset")]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="codes")
    purpose = models.CharField(max_length=16, choices=PURPOSES)
    channel = models.CharField(max_length=10, default="email")
    code_hash = models.CharField(max_length=64)
    challenge = models.CharField(max_length=40, unique=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)

    @staticmethod
    def hash_code(challenge: str, code: str) -> str:
        return _hash(f"{challenge}:{code}")


def new_sid() -> str:
    return secrets.token_hex(16)


class UserSession(TimeStamped):
    """A signed-in device. The refresh/access tokens carry the ``sid`` claim."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    sid = models.CharField(max_length=32, unique=True, default=new_sid)
    user_agent = models.CharField(max_length=300, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    last_seen_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)

    @property
    def active(self) -> bool:
        return self.revoked_at is None
