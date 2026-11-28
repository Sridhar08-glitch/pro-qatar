from __future__ import annotations

from typing import Any

from core.utils import client_ip

from .models import AuditLog


def log(
    action: str,
    actor=None,
    obj: Any = None,
    request=None,
    company=None,
    summary_en: str = "",
    summary_ar: str = "",
    **metadata: Any,
) -> AuditLog:
    """Write an audit record. ``obj`` is any model instance (type and pk are recorded)."""
    if actor is None and request is not None and getattr(request, "user", None) and request.user.is_authenticated:
        actor = request.user
    entity_type = obj.__class__.__name__ if obj is not None else metadata.pop("entity_type", "")
    entity_id = str(getattr(obj, "pk", "") or "") if obj is not None else str(metadata.pop("entity_id", ""))
    if company is None and obj is not None:
        if entity_type == "Company":
            company = obj
        else:
            guess = getattr(obj, "company", None)
            company = guess if hasattr(guess, "pk") else None
    safe_meta = {k: (v if isinstance(v, (str, int, float, bool, type(None), list, dict)) else str(v)) for k, v in metadata.items()}
    return AuditLog.objects.create(
        actor=actor if getattr(actor, "pk", None) else None,
        actor_label=(str(actor) if actor else "system")[:200],
        actor_kind=getattr(actor, "kind", "") if actor else "system",
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary_en=summary_en[:300],
        summary_ar=summary_ar[:300],
        company=company if getattr(company, "pk", None) else None,
        metadata=safe_meta,
        ip=client_ip(request) if request is not None else None,
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:300] if request is not None else ""),
    )
