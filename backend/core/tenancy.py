"""Tenant isolation in ONE place.

Every client-facing queryset goes through :func:`scope_queryset` (usually via
:class:`TenantScopedMixin`). A client user acts either as a *company* (header
``X-Company-Id``, membership required) or as an *individual* (no header), never both
at once, so company A can never reach company B's rows, and a company context never
sees an individual's private rows.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from django.db.models import Q, QuerySet
from django.utils.translation import gettext_lazy as _

from core.errors import APIError

CTX_ATTR = "_pq_access_context"


@dataclass
class AccessContext:
    user: Any = None
    is_staff: bool = False
    membership: Any = None
    company: Any = None
    individual: Any = None
    perms: set[str] = field(default_factory=set)

    @property
    def authenticated(self) -> bool:
        return self.user is not None and getattr(self.user, "is_authenticated", False)

    @property
    def role(self) -> str:
        if self.is_staff:
            return self.user.staff_role
        if self.membership:
            return self.membership.role
        return "individual" if self.individual else ""

    def has(self, perm: str) -> bool:
        return perm in self.perms


def get_context(request) -> AccessContext:
    """Resolve (and cache on the request) who is acting and in which tenant."""
    cached = getattr(request, CTX_ATTR, None)
    if cached is not None:
        return cached

    from accounts.rbac import permissions_for

    user = getattr(request, "user", None)
    ctx = AccessContext()
    if user is not None and user.is_authenticated:
        ctx.user = user
        if user.kind == "staff":
            ctx.is_staff = True
            ctx.perms = permissions_for(user)
        else:
            header = request.META.get("HTTP_X_COMPANY_ID")
            individual = getattr(user, "individual_profile", None) if hasattr(user, "individual_profile") else None
            memberships = list(user.memberships.filter(is_active=True, company__is_active=True).select_related("company"))
            if header:
                try:
                    company_id = int(header)
                except ValueError:
                    raise APIError("company_forbidden", _("You are not a member of this company."), 403)
                membership = next((m for m in memberships if m.company_id == company_id), None)
                if membership is None:
                    raise APIError("company_forbidden", _("You are not a member of this company."), 403)
                ctx.membership, ctx.company = membership, membership.company
            elif individual is not None:
                ctx.individual = individual
            elif memberships:
                ctx.membership, ctx.company = memberships[0], memberships[0].company
            ctx.perms = permissions_for(user, ctx.membership, has_individual=ctx.individual is not None)
    setattr(request, CTX_ATTR, ctx)
    return ctx


def scope_queryset(
    qs: QuerySet,
    ctx: AccessContext,
    company_field: str | None = "company",
    individual_field: str | None = "individual",
    employee_field: str | None = None,
) -> QuerySet:
    """Restrict ``qs`` to rows the acting user may touch. Staff see everything."""
    if not ctx.authenticated:
        return qs.none()
    if ctx.is_staff:
        return qs
    if ctx.company is not None:
        if company_field is None:
            return qs.none()
        scoped = qs.filter(**{company_field: ctx.company})
        if ctx.membership.role == "employee":
            # Employees only see rows tied to their own employee record.
            if not employee_field or ctx.membership.employee_id is None:
                return qs.none()
            scoped = scoped.filter(**{employee_field: ctx.membership.employee_id})
        return scoped
    if ctx.individual is not None:
        if individual_field is None:
            return qs.none()
        return qs.filter(**{individual_field: ctx.individual})
    return qs.none()


def owner_kwargs(ctx: AccessContext) -> dict[str, Any]:
    """Kwargs to stamp ownership (company or individual) onto a new row."""
    if ctx.company is not None:
        return {"company": ctx.company}
    if ctx.individual is not None:
        return {"individual": ctx.individual}
    raise APIError("no_account", _("No company or individual account is active."), 403)


class TenantScopedMixin:
    """Mixin for DRF views: ``get_queryset`` is always tenant scoped."""

    tenant_company_field: str | None = "company"
    tenant_individual_field: str | None = "individual"
    tenant_employee_field: str | None = None

    def access(self) -> AccessContext:
        return get_context(self.request)

    def get_queryset(self):
        qs = super().get_queryset()
        return scope_queryset(qs, self.access(), self.tenant_company_field, self.tenant_individual_field, self.tenant_employee_field)
