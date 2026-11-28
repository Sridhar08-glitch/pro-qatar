from __future__ import annotations

from django.db.models import Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from core.permissions import HasPermission
from core.utils import csv_response
from core.views import paginate

from .models import AuditLog


def audit_dict(a: AuditLog) -> dict:
    return {"id": a.id, "at": a.created_at, "actor": a.actor_label, "actor_id": a.actor_id, "action": a.action, "entity_type": a.entity_type, "entity_id": a.entity_id,
            "summary": {"en": a.summary_en or a.action, "ar": a.summary_ar or a.summary_en or a.action}, "company_id": a.company_id, "metadata": a.metadata, "ip": a.ip}


class AuditSearch(APIView):
    """Audit log search: who, what, when, from where. Staff with audit permission only."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.audit.view"

    def get(self, request):
        qp = request.query_params
        qs = AuditLog.objects.select_related("actor")
        if qp.get("q"):
            qs = qs.filter(Q(action__icontains=qp["q"]) | Q(actor_label__icontains=qp["q"]) | Q(summary_en__icontains=qp["q"]) | Q(entity_id__icontains=qp["q"]))
        for param, lookup in (("actor", "actor_id"), ("action", "action__startswith"), ("entity_type", "entity_type"), ("entity_id", "entity_id"), ("company", "company_id")):
            if qp.get(param):
                qs = qs.filter(**{lookup: qp[param]})
        if qp.get("from"):
            qs = qs.filter(created_at__date__gte=qp["from"])
        if qp.get("to"):
            qs = qs.filter(created_at__date__lte=qp["to"])
        if qp.get("format") == "csv":
            return csv_response("audit.csv", ["when", "actor", "action", "entity", "id", "ip"], [[a.created_at.isoformat(), a.actor_label, a.action, a.entity_type, a.entity_id, a.ip or ""] for a in qs[:5000]])
        return paginate(request, list(qs[:5000]), audit_dict)
