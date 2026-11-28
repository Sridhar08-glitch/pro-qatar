from __future__ import annotations

from rest_framework.permissions import BasePermission

from core.errors import APIError
from core.tenancy import get_context
from django.utils.translation import gettext_lazy as _


class HasPermission(BasePermission):
    """Permission check driven by the view.

    Views declare either ``required_perm = "x.y"`` or ``perm_map = {"list": "x.view", "post": "x.create"}``
    (keys are viewset actions or lower-case HTTP methods). Missing mapping means any authenticated user.
    Staff permissions start with ``staff.``; clients never hold them.
    """

    def has_permission(self, request, view) -> bool:
        if not (request.user and request.user.is_authenticated):
            return False
        ctx = get_context(request)
        perm_map = getattr(view, "perm_map", None)
        needed = None
        if perm_map:
            needed = perm_map.get(getattr(view, "action", None) or request.method.lower(), perm_map.get(request.method.lower(), perm_map.get("*")))
        else:
            needed = getattr(view, "required_perm", None)
        if needed is None:
            return True
        wanted = (needed,) if isinstance(needed, str) else tuple(needed)
        if any(ctx.has(p) for p in wanted):
            return True
        raise APIError("permission_denied", _("You do not have permission to do this."), 403)


class IsStaffUser(BasePermission):
    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and request.user.kind == "staff")
