from __future__ import annotations

from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import UserSession


class SessionAwareJWTAuthentication(JWTAuthentication):
    """JWT auth that also rejects tokens whose device session was revoked (session/device list)."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        sid = validated_token.get("sid")
        if sid:
            session = UserSession.objects.filter(sid=sid, user=user).first()
            if session is None or session.revoked_at is not None:
                raise AuthenticationFailed("Session has been signed out.", code="session_revoked")
            now = timezone.now()
            if (now - session.last_seen_at).total_seconds() > 300:
                UserSession.objects.filter(pk=session.pk).update(last_seen_at=now)
        return user
