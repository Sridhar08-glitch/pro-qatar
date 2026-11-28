"""Consistent error envelope: {"error": {"code", "message", "fields"}}."""
from __future__ import annotations

from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from django.utils.translation import gettext as _
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


class APIError(exceptions.APIException):
    """Domain error with a stable machine readable ``code``."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "bad_request"

    def __init__(self, code: str, message: str, status_code: int | None = None, fields: dict[str, Any] | None = None):
        super().__init__(detail=message, code=code)
        self.code = code
        self.message = str(message)
        self.fields = fields or {}
        if status_code:
            self.status_code = status_code


def conflict(code: str, message: str, fields: dict | None = None) -> APIError:
    return APIError(code, message, status.HTTP_409_CONFLICT, fields)


def forbidden(code: str, message: str) -> APIError:
    return APIError(code, message, status.HTTP_403_FORBIDDEN)


def not_found(message: str | None = None, code: str = "not_found") -> APIError:
    return APIError(code, message or _("Not found."), status.HTTP_404_NOT_FOUND)


def _flatten(detail: Any) -> Any:
    if isinstance(detail, dict):
        return {k: _flatten(v) for k, v in detail.items()}
    if isinstance(detail, (list, tuple)):
        flat = [_flatten(v) for v in detail]
        if all(isinstance(v, str) for v in flat):
            return flat
        return flat
    return str(detail)


def error_response(code: str, message: str, http_status: int, fields: dict | None = None, headers: dict | None = None) -> Response:
    body = {"error": {"code": code, "message": str(message), "fields": fields or {}}}
    return Response(body, status=http_status, headers=headers)


def exception_handler(exc: Exception, context: dict) -> Response | None:
    if isinstance(exc, APIError):
        return error_response(exc.code, exc.message, exc.status_code, exc.fields)
    if isinstance(exc, Http404):
        return error_response("not_found", _("Not found."), 404)
    if isinstance(exc, DjangoPermissionDenied):
        return error_response("permission_denied", _("You do not have permission to do this."), 403)

    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    headers = {}
    if "Retry-After" in response:
        headers["Retry-After"] = response["Retry-After"]

    if isinstance(exc, exceptions.ValidationError):
        fields = _flatten(exc.detail)
        if isinstance(fields, list):
            fields = {"non_field_errors": fields}
        return error_response("validation_error", _("Some fields are not valid."), 400, fields)
    if isinstance(exc, exceptions.NotAuthenticated):
        return error_response("not_authenticated", _("Authentication credentials were not provided or are invalid."), 401)
    if isinstance(exc, exceptions.AuthenticationFailed):
        return error_response("authentication_failed", _("Authentication credentials were not provided or are invalid."), 401)
    if isinstance(exc, exceptions.PermissionDenied):
        return error_response("permission_denied", str(exc.detail) if exc.detail and str(exc.detail) != "You do not have permission to perform this action." else _("You do not have permission to do this."), 403)
    if isinstance(exc, exceptions.NotFound):
        return error_response("not_found", _("Not found."), 404)
    if isinstance(exc, exceptions.Throttled):
        return error_response("throttled", _("Too many requests. Please try again later."), 429, headers=headers)
    if isinstance(exc, exceptions.MethodNotAllowed):
        return error_response("method_not_allowed", _("Method not allowed."), 405)
    if isinstance(exc, exceptions.ParseError):
        return error_response("parse_error", _("Malformed request."), 400)
    if isinstance(exc, exceptions.UnsupportedMediaType):
        return error_response("unsupported_media_type", _("Unsupported media type."), 415)
    return error_response("error", str(exc.detail) if hasattr(exc, "detail") else _("Error."), response.status_code)
