"""Short-lived signed download URLs. Authorisation is checked when the URL is issued."""
from __future__ import annotations

from django.conf import settings
from django.core import signing

SALT = "proqatar.file-download"


def make_token(stored_file_id: int, user_id: int | None, thumb: bool = False) -> str:
    return signing.dumps({"f": stored_file_id, "u": user_id, "t": thumb}, salt=SALT)


def read_token(token: str) -> dict:
    return signing.loads(token, salt=SALT, max_age=settings.SIGNED_URL_TTL_SECONDS)


def signed_url(stored_file, user=None, thumb: bool = False) -> dict:
    token = make_token(stored_file.id, getattr(user, "id", None), thumb)
    return {"url": f"{settings.PUBLIC_BASE_URL}/api/v1/files/download/{token}/", "expires_in": settings.SIGNED_URL_TTL_SECONDS}
