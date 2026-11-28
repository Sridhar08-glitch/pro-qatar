"""Data export and deletion on request (clients can export their data and ask for documents to be deleted)."""
from __future__ import annotations

from django.conf import settings
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from billing.models import Invoice
from core.errors import APIError
from core.permissions import HasPermission
from core.tenancy import get_context, scope_queryset
from documents.models import Document
from documents.services import delete_document
from requests_app.models import Request


class DataExport(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "data.export"

    def get(self, request):
        ctx = get_context(request)
        from clients.views import company_dict, employee_dict, family_dict, individual_dict
        from documents.views import document_dict
        from requests_app.views import request_dict

        data: dict = {"exported_at": timezone.now(), "user": {"name": request.user.full_name, "email": request.user.email, "phone": request.user.phone}}
        docs = scope_queryset(Document.objects.filter(deleted_at__isnull=True), ctx, "company", "individual", "employee").select_related("document_type", "employee", "family_member", "company", "individual")
        reqs = scope_queryset(Request.objects.select_related("service__authority", "service__category", "service__flow", "bundle", "company", "individual", "officer"), ctx, "company", "individual")
        if ctx.company:
            data["company"] = company_dict(ctx.company)
            data["employees"] = [employee_dict(e, True) for e in ctx.company.employees.filter(deleted_at__isnull=True)]
        if ctx.individual:
            data["individual"] = individual_dict(ctx.individual)
            data["family"] = [family_dict(f) for f in ctx.individual.family.filter(deleted_at__isnull=True)]
        data["documents"] = [document_dict(d, True) for d in docs]
        data["requests"] = [request_dict(r, True) for r in reqs]
        data["invoices"] = [{"number": i.number, "status": i.status, "total_minor": i.total_minor, "issued_on": i.issued_on} for i in scope_queryset(Invoice.objects.all(), ctx, "company", "individual")]
        audit("data.exported", request=request, entity_type="Export", company=ctx.company)
        return Response(data)


class DeletionRequest(APIView):
    """Soft-delete documents on the client's request (kept for the retention window, then purged by a job)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "data.delete"

    def post(self, request):
        ids = request.data.get("document_ids") or []
        if not ids:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"document_ids": [_("Choose at least one document.")]})
        ctx = get_context(request)
        docs = scope_queryset(Document.objects.filter(deleted_at__isnull=True, pk__in=ids), ctx, "company", "individual", "employee")
        n = 0
        for d in docs:
            delete_document(d, request.user, request)
            n += 1
        return Response({"deleted": n, "retention_days": settings.DELETED_FILE_RETENTION_DAYS})
