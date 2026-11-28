from __future__ import annotations

from django.db import transaction
from django.db.models import Q
from django.utils.translation import gettext as _
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from catalogue.models import LifecycleStage
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.tenancy import get_context
from core.utils import days_left, normalise_phone, today
from core.views import apply_fields, paginate, parse_date, require
from documents.models import Document, DocumentRequest
from notifications.expiry import radar_documents, radar_item

from . import services
from .models import Company, Employee, FamilyMember, Individual

TRACKED = ("qid", "passport", "health-card", "work-permit")


def company_dict(c: Company) -> dict:
    docs = {d.document_type.code: d for d in c.documents.filter(employee__isnull=True, deleted_at__isnull=True).select_related("document_type")}

    def reg(code, number):
        d = docs.get(code)
        return {"number": number or None, "expiry_date": d.expiry_date if d and d.expiry_confirmed else None, "days_left": days_left(d.expiry_date) if d and d.expiry_confirmed else None,
                "document_id": d.id if d else None}

    return {"id": c.id, "name": {"en": c.name, "ar": c.name_ar or c.name}, "plan": c.plan, "since": c.since, "city": c.city,
            "assigned_officer": {"id": c.assigned_officer_id, "name": c.assigned_officer.full_name} if c.assigned_officer_id else None,
            "registrations": {"cr": reg("cr", c.cr_no), "licence": reg("commercial-licence", c.licence_no), "establishment": reg("est", c.establishment_no),
                              "tax": reg("tax-card", c.tax_no), "chamber": reg("chamber-cert", c.chamber_no), "lease": reg("lease", "")},
            "contact": {"name": {"en": c.contact_name, "ar": c.contact_name_ar or c.contact_name}, "role": c.contact_role, "phone": c.contact_phone, "email": c.contact_email},
            "address": {"en": c.address_en, "ar": c.address_ar}, "compliance_score": c.compliance_score,
            "approval": {"required": c.approval_required, "threshold_minor": c.approval_threshold_minor}, "is_demo": c.is_demo}


def employee_dict(e: Employee, detail: bool = False) -> dict:
    docs = {d.document_type.code: d for d in e.documents.filter(deleted_at__isnull=True).select_related("document_type")}

    def exp(code):
        d = docs.get(code)
        if d is None:
            return {"expiry_date": None, "days_left": None, "status": "missing"}
        if not d.expiry_confirmed or d.expiry_date is None:
            return {"expiry_date": None, "days_left": None, "status": "unconfirmed", "document_id": d.id}
        left = days_left(d.expiry_date)
        return {"expiry_date": d.expiry_date, "days_left": left, "status": "expired" if left < 0 else "expiring" if left <= 90 else "valid", "document_id": d.id}

    data = {"id": e.id, "name": {"en": e.name, "ar": e.name_ar or e.name}, "nationality": e.nationality, "job_title": e.job_title, "department": e.department,
            "qid_number": e.qid_number, "passport_number": e.passport_number, "health_card_number": e.health_card_number, "work_permit_status": e.work_permit_status,
            "visa_status": e.visa_status, "phone": e.phone, "email": e.email, "status": e.status, "lifecycle_phase": e.lifecycle_phase, "joined_on": e.joined_on,
            "qid": exp("qid"), "passport": exp("passport"), "health_card": exp("health-card"), "work_permit": exp("work-permit")}
    nxt = [x["days_left"] for x in (data["qid"], data["passport"], data["health_card"], data["work_permit"]) if x["days_left"] is not None]
    data["next_expiry_days"] = min(nxt) if nxt else None
    if detail:
        data["documents"] = [{"id": d.id, "document_type": d.document_type.code, "name": {"en": d.document_type.name_en, "ar": d.document_type.name_ar}, "number": d.number,
                              "expiry_date": d.expiry_date, "expiry_confirmed": d.expiry_confirmed, "review_status": d.review_status} for d in docs.values()]
        data["lifecycle"] = lifecycle_for(e)
    return data


def lifecycle_for(e: Employee) -> dict:
    stages = list(LifecycleStage.objects.filter(kind="employee").prefetch_related("items__service"))
    current = next((s for s in stages if s.slug == e.lifecycle_phase), None)
    return {"phase": e.lifecycle_phase, "stages": [{"id": s.slug, "name": {"en": s.name_en, "ar": s.name_ar}, "current": s.slug == e.lifecycle_phase} for s in stages],
            "next_services": [i.service.slug for i in current.items.all() if i.service.active and i.service.co] if current else []}


def individual_dict(i: Individual) -> dict:
    return {"id": i.id, "name": {"en": i.name, "ar": i.name_ar or i.name}, "qid_number": i.qid_number, "nationality": i.nationality, "phone": i.phone, "email": i.email,
            "city": i.city, "address": i.address, "delivery_address": i.delivery_address, "is_demo": i.is_demo}


def family_dict(f: FamilyMember) -> dict:
    docs = list(f.documents.filter(deleted_at__isnull=True).select_related("document_type"))
    return {"id": f.id, "name": {"en": f.name, "ar": f.name_ar or f.name}, "relation": f.relation, "date_of_birth": f.date_of_birth, "nationality": f.nationality,
            "qid_number": f.qid_number, "passport_number": f.passport_number,
            "documents": [{"id": d.id, "document_type": d.document_type.code, "expiry_date": d.expiry_date, "days_left": days_left(d.expiry_date) if d.expiry_confirmed else None} for d in docs]}


def need_company(request) -> Company:
    ctx = get_context(request)
    if ctx.company is None:
        raise APIError("company_required", _("Send the X-Company-Id header to act as a company."), 400)
    return ctx.company


class CompanyView(APIView):
    perm_map = {"get": "company.view", "patch": "company.edit"}
    permission_classes = [IsAuthenticated, HasPermission]
    EDIT = ("name", "name_ar", "cr_no", "licence_no", "establishment_no", "tax_no", "chamber_no", "contact_name", "contact_name_ar", "contact_role", "contact_phone",
            "contact_email", "address_en", "address_ar", "city", "approval_required", "approval_threshold_minor")

    def get(self, request):
        return Response(company_dict(need_company(request)))

    def patch(self, request):
        c = need_company(request)
        changed = apply_fields(c, request.data, self.EDIT)
        c.save()
        audit("company.updated", request=request, obj=c, fields=changed)
        return Response(company_dict(c))


class ComplianceView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("company.view", "documents.view")}

    def get(self, request):
        ctx = get_context(request)
        if ctx.company:
            result = services.compliance(company=ctx.company)
            services.refresh_compliance(ctx.company)
        elif ctx.individual:
            result = services.compliance(individual=ctx.individual)
            services.record_snapshot(result, individual=ctx.individual)
        else:
            raise APIError("no_account", _("No company or individual account is active."), 403)
        result.pop("issues", None)
        return Response(result)


class ComplianceHistoryView(APIView):
    """Score trend for the dashboard chart: ``?days=90`` (7..730). Points are the recorded daily readings plus today's live score."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("company.view", "documents.view")}

    def get(self, request):
        ctx = get_context(request)
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"days": [_("Enter a number.")]})
        if ctx.company:
            return Response(services.compliance_history(company=ctx.company, days=days))
        if ctx.individual:
            return Response(services.compliance_history(individual=ctx.individual, days=days))
        raise APIError("no_account", _("No company or individual account is active."), 403)


class RadarView(APIView):
    """Expiry Radar for the acting client (company, employees, family, personal documents)."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("documents.view", "employees.view_self")}

    def get(self, request):
        ctx = get_context(request)
        within = int(request.query_params.get("within_days", 90))
        qs = radar_documents(company=ctx.company, individual=ctx.individual, within_days=within)
        if ctx.membership and ctx.membership.role == "employee":
            qs = qs.filter(employee_id=ctx.membership.employee_id)
        items = [radar_item(d) for d in qs]
        return Response({"within_days": within, "count": len(items), "items": items})


class EmployeeList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("employees.view", "employees.view_self"), "post": "employees.manage"}
    EDIT = ("name", "name_ar", "nationality", "job_title", "department", "qid_number", "passport_number", "health_card_number", "work_permit_status", "visa_status", "phone",
            "email", "status", "lifecycle_phase", "joined_on")

    def get(self, request):
        c = need_company(request)
        ctx = get_context(request)
        qs = Employee.objects.filter(company=c, deleted_at__isnull=True)
        if ctx.membership.role == "employee":
            qs = qs.filter(pk=ctx.membership.employee_id)
        qp = request.query_params
        if qp.get("q"):
            qs = qs.filter(Q(name__icontains=qp["q"]) | Q(name_ar__icontains=qp["q"]) | Q(qid_number__icontains=qp["q"]) | Q(job_title__icontains=qp["q"]))
        for f in ("status", "department", "nationality", "lifecycle_phase"):
            if qp.get(f):
                qs = qs.filter(**{f: qp[f]})
        rows = [employee_dict(e) for e in qs.order_by("name")]
        if qp.get("expiring_within"):
            n = int(qp["expiring_within"])
            rows = [r for r in rows if r["next_expiry_days"] is not None and r["next_expiry_days"] <= n]
        if qp.get("ordering") == "next_expiry":
            rows.sort(key=lambda r: (r["next_expiry_days"] is None, r["next_expiry_days"] or 0))
        return paginate(request, rows, lambda r: r)

    @transaction.atomic
    def post(self, request):
        c = need_company(request)
        require(request.data, "name")
        e = Employee(company=c)
        apply_fields(e, request.data, self.EDIT)
        e.phone = normalise_phone(e.phone) or ""
        e.save()
        audit("employee.created", request=request, obj=e, company=c)
        return Response(employee_dict(e, True), status=201)


class EmployeeDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("employees.view", "employees.view_self"), "patch": "employees.manage", "delete": "employees.manage"}

    def obj(self, request, pk) -> Employee:
        c = need_company(request)
        qs = Employee.objects.filter(company=c, pk=pk, deleted_at__isnull=True)
        ctx = get_context(request)
        if ctx.membership.role == "employee":
            qs = qs.filter(pk=ctx.membership.employee_id)
        e = qs.first()
        if e is None:
            raise not_found()
        return e

    def get(self, request, pk):
        return Response(employee_dict(self.obj(request, pk), True))

    def patch(self, request, pk):
        e = self.obj(request, pk)
        changed = apply_fields(e, request.data, EmployeeList.EDIT)
        e.save()
        audit("employee.updated", request=request, obj=e, company=e.company, fields=changed)
        return Response(employee_dict(e, True))

    def delete(self, request, pk):
        e = self.obj(request, pk)
        e.soft_delete(request.user)
        audit("employee.deleted", request=request, obj=e, company=e.company)
        return Response(status=204)


class EmployeeLink(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "employees.manage"

    def post(self, request, pk):
        from django.conf import settings

        c = need_company(request)
        e = Employee.objects.filter(company=c, pk=pk, deleted_at__isnull=True).first()
        if e is None:
            raise not_found()
        link, token = services.issue_link("employee", request.user, employee=e)
        audit("employee.link_issued", request=request, obj=e, company=c)
        return Response({"url": f"{settings.FRONTEND_BASE_URL}/me.html#/{token}", "token": token, "expires_at": link.expires_at}, status=201)

    def delete(self, request, pk):
        c = need_company(request)
        e = Employee.objects.filter(company=c, pk=pk).first()
        if e is None:
            raise not_found()
        return Response({"revoked": services.revoke_links(e, request.user)})


class EmployeeImport(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "employees.manage"

    def post(self, request):
        c = need_company(request)
        if "file" in request.FILES:
            content = request.FILES["file"].read().decode("utf-8-sig", "replace")
        else:
            content = request.data.get("csv", "")
        return Response(services.import_employees(c, content, request.user, dry_run=str(request.data.get("dry_run", "")).lower() in ("1", "true")), status=200)


class IndividualView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "documents.view", "patch": "profile.edit"}

    def _ind(self, request) -> Individual:
        ind = get_context(request).individual
        if ind is None:
            raise APIError("no_account", _("No company or individual account is active."), 403)
        return ind

    def get(self, request):
        return Response(individual_dict(self._ind(request)))

    def patch(self, request):
        i = self._ind(request)
        apply_fields(i, request.data, ("name", "name_ar", "qid_number", "nationality", "city", "address", "delivery_address"))
        i.save()
        audit("individual.updated", request=request, obj=i)
        return Response(individual_dict(i))


class FamilyList(IndividualView):
    perm_map = {"get": "documents.view", "post": "family.manage"}

    def get(self, request):
        return Response([family_dict(f) for f in self._ind(request).family.filter(deleted_at__isnull=True)])

    def post(self, request):
        ind = self._ind(request)
        require(request.data, "name", "relation")
        f = FamilyMember(individual=ind)
        apply_fields(f, request.data, ("name", "name_ar", "relation", "nationality", "qid_number", "passport_number"))
        f.date_of_birth = parse_date(request.data.get("date_of_birth"), "date_of_birth")
        f.save()
        audit("family.created", request=request, obj=f)
        return Response(family_dict(f), status=201)


class FamilyDetail(IndividualView):
    perm_map = {"get": "documents.view", "patch": "family.manage", "delete": "family.manage"}

    def _f(self, request, pk):
        f = self._ind(request).family.filter(pk=pk, deleted_at__isnull=True).first()
        if f is None:
            raise not_found()
        return f

    def get(self, request, pk):
        return Response(family_dict(self._f(request, pk)))

    def patch(self, request, pk):
        f = self._f(request, pk)
        apply_fields(f, request.data, ("name", "name_ar", "relation", "nationality", "qid_number", "passport_number"))
        if "date_of_birth" in request.data:
            f.date_of_birth = parse_date(request.data["date_of_birth"], "date_of_birth")
        f.save()
        return Response(family_dict(f))

    def delete(self, request, pk):
        f = self._f(request, pk)
        f.soft_delete(request.user)
        audit("family.deleted", request=request, obj=f)
        return Response(status=204)


# ------------------------------------------------------------------------------ token based pages (no login)
class SelfServiceBase(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "upload"


class SelfServiceView(SelfServiceBase):
    """The employee's own page: status of their documents and the documents we still need from them."""

    def get(self, request, token):
        link = services.resolve_link(token, "employee")
        e = link.employee
        pending = DocumentRequest.objects.filter(subject_employee=e, status__in=["requested", "rejected"]).select_related("document_type", "request")
        return Response({"employee": employee_dict(e), "company": e.company.name, "expires_at": link.expires_at,
                         "requested_documents": [{"id": d.id, "document_type": d.document_type.code, "name": {"en": d.document_type.name_en, "ar": d.document_type.name_ar},
                                                  "status": d.status, "due_date": d.due_date, "request": d.request.ref if d.request_id else None,
                                                  "accepted_types": d.document_type.accepted_list, "max_size_mb": d.document_type.max_size_mb,
                                                  "rejection": d.rejection_text or (d.rejection_reason.name_en if d.rejection_reason_id else "")} for d in pending]})


class SelfServiceUpload(SelfServiceBase):
    def post(self, request, token, pk):
        from documents import services as docs

        link = services.resolve_link(token, "employee")
        dr = DocumentRequest.objects.filter(pk=pk, subject_employee=link.employee).first()
        if dr is None:
            raise not_found()
        docs.submit_files(dr, request.FILES.getlist("files") or request.FILES.getlist("file"), uploader_label=f"{link.employee.name} (self-service link)")
        return Response({"id": dr.id, "status": dr.status})
