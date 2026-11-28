"""Role based permissions: one matrix for client roles and one for staff roles."""
from __future__ import annotations

from typing import Iterable

# --------------------------------------------------------------------- client side
CLIENT_ROLES = ("owner", "admin", "hr", "manager", "finance", "employee")

_ALL_CLIENT = {
    "company.view", "company.edit", "team.view", "team.manage",
    "employees.view", "employees.manage", "employees.view_self",
    "requests.view", "requests.create", "requests.approve", "requests.rate",
    "documents.view", "documents.upload", "documents.delete",
    "billing.view", "billing.pay", "wallet.topup",
    "messages.send", "reports.view", "updates.view", "data.export", "data.delete",
    "notifications.manage", "signatures.view", "signatures.sign",
}

CLIENT_PERMISSIONS: dict[str, set[str]] = {
    "owner": set(_ALL_CLIENT),
    "admin": _ALL_CLIENT - {"data.delete"},
    "hr": {
        "company.view", "team.view", "employees.view", "employees.manage", "requests.view", "requests.create",
        "requests.rate", "documents.view", "documents.upload", "messages.send", "reports.view", "updates.view",
        "notifications.manage", "signatures.view",
    },
    "manager": {
        "company.view", "team.view", "employees.view", "requests.view", "requests.approve", "requests.rate",
        "documents.view", "billing.view", "messages.send", "reports.view", "updates.view", "notifications.manage", "signatures.view",
    },
    "finance": {
        "company.view", "team.view", "requests.view", "documents.view", "billing.view", "billing.pay",
        "wallet.topup", "messages.send", "reports.view", "updates.view", "notifications.manage",
    },
    "employee": {"employees.view_self", "requests.view", "documents.upload", "documents.view", "updates.view",
                 "notifications.manage"},
}

# An individual (private resident) owns their own account and has every personal permission.
INDIVIDUAL_PERMISSIONS = {
    "profile.edit", "requests.view", "requests.create", "requests.rate", "documents.view", "documents.upload",
    "documents.delete", "billing.view", "billing.pay", "wallet.topup", "messages.send", "updates.view",
    "family.manage", "data.export", "data.delete", "notifications.manage", "signatures.view", "signatures.sign",
}

# --------------------------------------------------------------------- staff side
STAFF_ROLES = ("officer", "senior_officer", "manager", "finance", "admin")

_OFFICER = {
    "staff.access", "staff.requests.work", "staff.documents.review", "staff.messages", "staff.companies.view",
    "staff.expiry.view", "staff.catalogue.view", "staff.updates.view", "staff.reports.view_basic",
    "staff.documents.request", "staff.requests.create", "staff.signatures.view", "staff.tasks",
}
_SENIOR = _OFFICER | {"staff.requests.assign", "staff.requests.bulk", "staff.requests.escalate", "staff.companies.edit",
                      "staff.upsell.view", "staff.workload.view", "staff.updates.remind", "staff.catalogue.verify",
                      "staff.signatures.manage"}
_MANAGER = _SENIOR | {"staff.catalogue.edit", "staff.updates.manage", "staff.updates.publish", "staff.reports.view",
                      "staff.partners.manage", "staff.audit.view", "staff.waive", "staff.billing.view", "staff.tasks.all"}
_FINANCE = {"staff.access", "staff.billing.view", "staff.billing.manage", "staff.ledger.manage", "staff.reports.view",
            "staff.companies.view", "staff.payments.confirm", "staff.integrations.manage", "staff.tasks"}
STAFF_PERMISSIONS: dict[str, set[str]] = {
    "officer": _OFFICER,
    "senior_officer": _SENIOR,
    "manager": _MANAGER | {"staff.billing.view"},
    "finance": _FINANCE,
    "admin": _MANAGER | _FINANCE | {"staff.users.manage", "staff.settings.manage", "staff.demo.manage", "staff.business.manage"},
}


def permissions_for(user, membership=None, has_individual: bool = False) -> set[str]:
    if not user or not user.is_authenticated:
        return set()
    if user.kind == "staff":
        return set(STAFF_PERMISSIONS.get(user.staff_role or "", set()))
    if membership is not None:
        return set(CLIENT_PERMISSIONS.get(membership.role, set()))
    if has_individual:
        return set(INDIVIDUAL_PERMISSIONS)
    return set()


def role_matrix() -> dict[str, list[str]]:
    """Human readable matrix (used by the contract endpoint /auth/roles)."""
    out = {f"client:{r}": sorted(p) for r, p in CLIENT_PERMISSIONS.items()}
    out["client:individual"] = sorted(INDIVIDUAL_PERMISSIONS)
    out.update({f"staff:{r}": sorted(p) for r, p in STAFF_PERMISSIONS.items()})
    return out


def any_perm(granted: Iterable[str], wanted: Iterable[str]) -> bool:
    return bool(set(granted) & set(wanted))
