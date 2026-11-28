from __future__ import annotations

import secrets

from django.utils import timezone
from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from audit.services import log as audit
from core.errors import APIError
from core.permissions import HasPermission
from core.tenancy import get_context

from . import services
from .models import Invitation, Membership, OneTimeCode, User, UserSession
from .rbac import role_matrix
from .serializers import (AcceptInvitationSerializer, CodeSerializer, ForgotSerializer, InvitationSerializer, InviteCreateSerializer,
                          LoginSerializer, LoginVerifySerializer, MemberSerializer, MemberUpdateSerializer, OtpRequestSerializer,
                          PasswordChangeSerializer, RegisterCompanySerializer, RegisterIndividualSerializer, ResetSerializer,
                          SessionSerializer, UserSerializer, UserUpdateSerializer)


class Throttled(APIView):
    throttle_scope = "login"


def _me_payload(request, user: User, extra: dict | None = None) -> dict:
    ctx = get_context(request) if request is not None else None
    data = UserSerializer(user).data
    memberships = [
        {"company": {"id": m.company_id, "name": m.company.name, "name_ar": m.company.name_ar}, "role": m.role, "employee_id": m.employee_id}
        for m in user.memberships.filter(is_active=True).select_related("company")
    ]
    individual = getattr(user, "individual_profile", None)
    data["is_demo"] = bool(user.is_demo)
    data["memberships"] = memberships
    data["individual"] = {"id": individual.id, "name": individual.name} if individual else None
    if ctx is not None:
        data["context"] = {"company_id": ctx.company.id if ctx.company else None, "role": ctx.role, "permissions": sorted(ctx.perms)}
    if extra:
        data.update(extra)
    return data


class RegisterCompanyView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "signup"

    @extend_schema(request=RegisterCompanySerializer)
    def post(self, request):
        s = RegisterCompanySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user, company = services.register_company(s.validated_data, request)
        tokens = services.start_session(user, request)
        return Response({"user": UserSerializer(user).data, "company": {"id": company.id, "name": company.name}, **tokens}, status=201)


class RegisterIndividualView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "signup"

    @extend_schema(request=RegisterIndividualSerializer)
    def post(self, request):
        s = RegisterIndividualSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = services.register_individual(s.validated_data, request)
        tokens = services.start_session(user, request)
        return Response({"user": UserSerializer(user).data, **tokens}, status=201)


class LoginView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(request=LoginSerializer)
    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = services.check_credentials(s.validated_data["identifier"], s.validated_data["password"], request)
        methods = services.mfa_methods(user)
        if methods:
            row, code = services.create_code(user, "mfa", channel=user.login_otp_channel)
            if user.login_otp_enabled:
                from notifications.services import send_message

                send_message(user, user.login_otp_channel, "login_code", code=code, minutes=10)
            return Response({"mfa_required": True, "challenge": row.challenge, "methods": [m if m == "totp" else "otp" for m in methods]})
        tokens = services.start_session(user, request)
        audit("auth.login", actor=user, obj=user, request=request)
        return Response({"mfa_required": False, "user": UserSerializer(user).data, **tokens})


class OtpRequestView(Throttled):
    """Passwordless sign-in for client accounts: send a one-time code by e-mail, SMS or WhatsApp."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "otp"

    @extend_schema(request=OtpRequestSerializer)
    def post(self, request):
        s = OtpRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.get_by_identifier(s.validated_data["identifier"])
        if user is not None and user.is_active and user.kind == "client":
            row = services.send_code(user, "login", s.validated_data["channel"])
            challenge = row.challenge
        else:  # same response shape for unknown accounts (no enumeration)
            challenge = secrets.token_urlsafe(24)
        return Response({"challenge": challenge, "expires_in": 600})


class LoginVerifyView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "otp"

    @extend_schema(request=LoginVerifySerializer)
    def post(self, request):
        s = LoginVerifySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        challenge, code, method = s.validated_data["challenge"], s.validated_data["code"], s.validated_data["method"]
        row = OneTimeCode.objects.filter(challenge=challenge, purpose__in=["login", "mfa"], used_at__isnull=True).select_related("user").first()
        if row is None or row.expires_at < timezone.now() or row.attempts >= 5:
            raise APIError("invalid_code", _("The code is not correct or has expired."), 400)
        if method == "totp":
            if row.purpose != "mfa" or not services.verify_totp(row.user, code):
                row.attempts += 1
                row.save(update_fields=["attempts"])
                raise APIError("invalid_code", _("The code is not correct or has expired."), 400)
            row.used_at = timezone.now()
            row.save(update_fields=["used_at"])
        else:
            services.verify_code(challenge, code, row.purpose)
        user = row.user
        if not user.is_active:
            raise APIError("invalid_credentials", _("The e-mail/phone or password is not correct."), 401)
        if row.purpose == "login" and row.channel == "email" and user.email_verified_at is None:
            user.email_verified_at = timezone.now()
            user.save(update_fields=["email_verified_at"])
        tokens = services.start_session(user, request)
        audit("auth.login", actor=user, obj=user, request=request, method=method)
        return Response({"user": UserSerializer(user).data, **tokens})


class RefreshView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    def post(self, request):
        from rest_framework_simplejwt.serializers import TokenRefreshSerializer
        from rest_framework_simplejwt.exceptions import InvalidToken

        s = TokenRefreshSerializer(data=request.data)
        try:
            s.is_valid(raise_exception=True)
        except (TokenError, InvalidToken):
            raise APIError("invalid_token", _("The session has expired. Please sign in again."), 401)
        refresh = RefreshToken(s.validated_data["refresh"])
        sid = refresh.get("sid")
        if sid and not UserSession.objects.filter(sid=sid, revoked_at__isnull=True).exists():
            raise APIError("invalid_token", _("The session has expired. Please sign in again."), 401)
        return Response({"access": s.validated_data["access"], "refresh": s.validated_data.get("refresh")})


class LogoutView(APIView):
    def post(self, request):
        token = request.data.get("refresh")
        if token:
            try:
                refresh = RefreshToken(token)
                sid = refresh.get("sid")
                if sid:
                    session = UserSession.objects.filter(sid=sid, user=request.user).first()
                    if session:
                        services.revoke_session(session)
                try:
                    refresh.blacklist()
                except Exception:
                    pass
            except TokenError:
                pass
        audit("auth.logout", actor=request.user, obj=request.user, request=request)
        return Response(status=204)


class MeView(APIView):
    def get(self, request):
        return Response(_me_payload(request, request.user))

    @extend_schema(request=UserUpdateSerializer)
    def patch(self, request):
        s = UserUpdateSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(_me_payload(request, request.user))


class RolesView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    def get(self, request):
        return Response(role_matrix())


class SessionListView(generics.ListAPIView):
    serializer_class = SessionSerializer
    pagination_class = None

    def get_queryset(self):
        return UserSession.objects.filter(user=self.request.user, revoked_at__isnull=True).order_by("-last_seen_at")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        auth = self.request.auth
        ctx["current_sid"] = auth.get("sid") if auth is not None else None
        return ctx


class SessionDetailView(APIView):
    def delete(self, request, sid):
        session = UserSession.objects.filter(user=request.user, sid=sid, revoked_at__isnull=True).first()
        if session is None:
            raise APIError("not_found", _("Not found."), 404)
        services.revoke_session(session)
        audit("auth.session_revoked", actor=request.user, obj=session, request=request)
        return Response(status=204)


class PasswordChangeView(APIView):
    @extend_schema(request=PasswordChangeSerializer)
    def post(self, request):
        s = PasswordChangeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.change_password(request.user, s.validated_data["old_password"], s.validated_data["new_password"], request)
        return Response(status=204)


class PasswordForgotView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "otp"

    @extend_schema(request=ForgotSerializer)
    def post(self, request):
        s = ForgotSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.get_by_identifier(s.validated_data["identifier"])
        if user is not None and user.is_active:
            row = services.send_code(user, "reset", "email" if user.email else "sms")
            challenge = row.challenge
        else:
            challenge = secrets.token_urlsafe(24)
        return Response({"challenge": challenge})


class PasswordResetView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "otp"

    @extend_schema(request=ResetSerializer)
    def post(self, request):
        s = ResetSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.reset_password(s.validated_data["challenge"], s.validated_data["code"], s.validated_data["new_password"], request)
        return Response(status=204)


class VerifyRequestView(APIView):
    throttle_scope = "otp"

    def post(self, request, kind):
        if kind not in ("email", "phone"):
            raise APIError("not_found", _("Not found."), 404)
        user = request.user
        channel = "email" if kind == "email" else "sms"
        if (kind == "email" and not user.email) or (kind == "phone" and not user.phone):
            raise APIError("validation_error", _("Nothing to verify."), 400)
        row = services.send_code(user, f"verify_{kind}", channel)
        return Response({"challenge": row.challenge})


class VerifyConfirmView(APIView):
    throttle_scope = "otp"

    @extend_schema(request=CodeSerializer)
    def post(self, request, kind):
        s = CodeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        row = services.verify_code(s.validated_data["challenge"], s.validated_data["code"], f"verify_{kind}")
        if row.user_id != request.user.id:
            raise APIError("invalid_code", _("The code is not correct or has expired."), 400)
        field = "email_verified_at" if kind == "email" else "phone_verified_at"
        setattr(request.user, field, timezone.now())
        request.user.save(update_fields=[field])
        return Response({"verified": True})


class TotpSetupView(APIView):
    def post(self, request):
        return Response(services.totp_setup(request.user))


class TotpEnableView(APIView):
    def post(self, request):
        services.totp_enable(request.user, str(request.data.get("code", "")), request)
        return Response({"totp_enabled": True})


class TotpDisableView(APIView):
    def post(self, request):
        services.totp_disable(request.user, str(request.data.get("password", "")), request)
        return Response({"totp_enabled": False})


# --------------------------------------------------------------------------- team (company) management
class TeamMixin:
    def company(self):
        ctx = get_context(self.request)
        if ctx.company is None:
            raise APIError("company_required", _("Send the X-Company-Id header to act as a company."), 400)
        return ctx.company


class MemberListView(TeamMixin, generics.ListAPIView):
    serializer_class = MemberSerializer
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "team.view"
    pagination_class = None

    def get_queryset(self):
        return Membership.objects.filter(company=self.company()).select_related("user").order_by("id")


class MemberDetailView(TeamMixin, APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "team.manage"

    def _get(self, pk):
        m = Membership.objects.filter(company=self.company(), pk=pk).select_related("user").first()
        if m is None:
            raise APIError("not_found", _("Not found."), 404)
        return m

    @extend_schema(request=MemberUpdateSerializer)
    def patch(self, request, pk):
        m = self._get(pk)
        s = MemberUpdateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if m.role == "owner" and get_context(request).role != "owner":
            raise APIError("permission_denied", _("Only an owner can change an owner."), 403)
        if s.validated_data.get("role") == "owner" and get_context(request).role != "owner":
            raise APIError("permission_denied", _("Only an owner can assign the owner role."), 403)
        if m.role == "owner" and (s.validated_data.get("role", "owner") != "owner" or s.validated_data.get("is_active") is False):
            if not Membership.objects.filter(company=m.company, role="owner", is_active=True).exclude(pk=m.pk).exists():
                raise APIError("last_owner", _("A company needs at least one owner."), 409)
        for key, value in s.validated_data.items():
            setattr(m, key, value)
        m.save()
        audit("team.member_updated", actor=request.user, obj=m, company=m.company, request=request, **{k: str(v) for k, v in s.validated_data.items()})
        return Response(MemberSerializer(m).data)

    def delete(self, request, pk):
        m = self._get(pk)
        if m.role == "owner" and not Membership.objects.filter(company=m.company, role="owner", is_active=True).exclude(pk=m.pk).exists():
            raise APIError("last_owner", _("A company needs at least one owner."), 409)
        m.is_active = False
        m.save(update_fields=["is_active"])
        audit("team.member_removed", actor=request.user, obj=m, company=m.company, request=request)
        return Response(status=204)


class InvitationListCreateView(TeamMixin, APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "team.view", "post": "team.manage"}

    def get(self, request):
        qs = Invitation.objects.filter(company=self.company(), accepted_at__isnull=True, revoked_at__isnull=True).order_by("-created_at")
        return Response(InvitationSerializer(qs, many=True).data)

    @extend_schema(request=InviteCreateSerializer)
    def post(self, request):
        s = InviteCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        inv = services.invite(self.company(), s.validated_data["email"], s.validated_data["role"], request.user, request)
        data = InvitationSerializer(inv).data
        return Response(data, status=201)


class InvitationRevokeView(TeamMixin, APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "team.manage"

    def delete(self, request, pk):
        inv = Invitation.objects.filter(company=self.company(), pk=pk, accepted_at__isnull=True).first()
        if inv is None:
            raise APIError("not_found", _("Not found."), 404)
        inv.revoked_at = timezone.now()
        inv.save(update_fields=["revoked_at"])
        audit("team.invitation_revoked", actor=request.user, obj=inv, company=inv.company, request=request)
        return Response(status=204)


class InvitationAcceptView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "signup"

    @extend_schema(request=AcceptInvitationSerializer)
    def post(self, request):
        s = AcceptInvitationSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = dict(s.validated_data)
        user = services.accept_invitation(d.pop("token"), d, request)
        tokens = services.start_session(user, request)
        return Response({"user": UserSerializer(user).data, **tokens}, status=201)


class InvitationLookupView(Throttled):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request):
        inv = Invitation.find(request.query_params.get("token", ""))
        if inv is None:
            raise APIError("invalid_invitation", _("This invitation is invalid or has expired."), 400)
        return Response({"company": inv.company.name, "email": inv.email, "role": inv.role,
                         "has_account": User.objects.filter(email__iexact=inv.email).exists()})
