"""Staff operations: companies list and 360, officers workload and capacity, upsell opportunities, staff users."""
from __future__ import annotations

import datetime as dt

from django.db.models import Count, Q, Sum
from django.utils.translation import gettext as _
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from audit.services import log as audit
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.utils import today
from core.views import apply_fields, paginate, require
from documents.models import Document
from notifications.expiry import radar_documents, radar_item

from . import services
from .models import PLANS, Company, Employee, Individual
from .views import company_dict, employee_dict, individual_dict


def _real(qs, request, field="is_demo"):
    return qs if request.query_params.get("include_demo") in ("1", "true") else qs.filter(**{field: False})


def company_row(c: Company) -> dict:
    from billing.models import Invoice
    from requests_app.models import Request

    nxt = Document.objects.filter(company=c, deleted_at__isnull=True, expiry_confirmed=True, expiry_date__isnull=False).order_by("expiry_date").first()
    outstanding = Invoice.objects.filter(company=c, status="unpaid").aggregate(n=Sum("total_minor"))["n"] or 0
    return {"id": c.id, "name": {"en": c.name, "ar": c.name_ar or c.name}, "plan": c.plan, "city": c.city, "since": c.since, "is_demo": c.is_demo,
            "employees": c.employees.filter(deleted_at__isnull=True).exclude(status="exited").count(), "open_requests": Request.objects.filter(company=c).exclude(status="done").count(),
            "next_expiry": {"date": nxt.expiry_date, "days_left": (nxt.expiry_date - today()).days, "document_type": nxt.document_type.code} if nxt else None,
            "outstanding_minor": outstanding, "officer": {"id": c.assigned_officer_id, "name": c.assigned_officer.full_name} if c.assigned_officer_id else None,
            "compliance_score": c.compliance_score}


class StaffCompanies(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.companies.view", "*": "staff.companies.edit"}

    def get(self, request):
        qs = _real(Company.objects.select_related("assigned_officer"), request)
        qp = request.query_params
        if qp.get("q"):
            qs = qs.filter(Q(name__icontains=qp["q"]) | Q(name_ar__icontains=qp["q"]) | Q(cr_no__icontains=qp["q"]))
        for f, lk in (("plan", "plan"), ("officer", "assigned_officer_id"), ("city", "city")):
            if qp.get(f):
                qs = qs.filter(**{lk: qp[f]})
        if qp.get("min_score"):
            qs = qs.filter(compliance_score__gte=int(qp["min_score"]))
        if qp.get("max_score"):
            qs = qs.filter(compliance_score__lte=int(qp["max_score"]))
        rows = [company_row(c) for c in qs]
        if qp.get("ordering") in ("compliance_score", "-compliance_score", "name"):
            key = qp["ordering"].lstrip("-")
            rows.sort(key=lambda r: (r[key] if key != "name" else r["name"]["en"]), reverse=qp["ordering"].startswith("-"))
        return paginate(request, rows, lambda r: r)

    def post(self, request):
        """Staff create a client company (permission staff.companies.edit)."""
        d = request.data
        require(d, "name")
        name = str(d["name"]).strip()
        fields: dict[str, list] = {}
        if not name or len(name) > 200:
            fields["name"] = [_("Enter a company name (up to 200 characters).")]
        name_ar = str(d.get("name_ar") or "").strip()
        if len(name_ar) > 200:
            fields["name_ar"] = [_("Too long.")]
        cr_no = str(d.get("cr_no") or "").strip()
        if cr_no and (len(cr_no) > 40 or not cr_no.replace("-", "").replace("/", "").isalnum()):
            fields["cr_no"] = [_("Enter a valid commercial registration number.")]
        plan = d.get("plan") or "payg"
        if plan not in dict(PLANS):
            fields["plan"] = [_("Unknown plan.")]
        officer = None
        if d.get("assigned_officer") not in (None, ""):
            officer = User.objects.filter(pk=d["assigned_officer"], kind="staff", is_active=True).first() if str(d["assigned_officer"]).isdigit() else None
            if officer is None:
                fields["assigned_officer"] = [_("Unknown staff member.")]
        if cr_no and not fields.get("cr_no") and Company.objects.filter(cr_no__iexact=cr_no).exists():
            raise APIError("conflict", _("A company with this commercial registration number already exists."), 409, {"cr_no": [_("Already registered.")]})
        if fields:
            raise APIError("validation_error", _("Some fields are not valid."), 400, fields)
        c = Company.objects.create(name=name, name_ar=name_ar, cr_no=cr_no, plan=plan, assigned_officer=officer, city=str(d.get("city") or "")[:60])
        audit("company.staff_created", request=request, obj=c, name=c.name, plan=plan, cr_no=cr_no)
        return Response(company_row(c), status=201)


class StaffCompany360(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.companies.view", "*": "staff.companies.edit"}

    def _c(self, pk) -> Company:
        c = Company.objects.filter(pk=pk).select_related("assigned_officer").first()
        if c is None:
            raise not_found()
        return c

    def get(self, request, pk):
        from billing.models import Invoice
        from billing.views import invoice_dict
        from requests_app.models import Request
        from requests_app.views import request_dict

        c = self._c(pk)
        comp = services.compliance(company=c)
        return Response({
            "company": company_dict(c), "row": company_row(c), "notes": c.notes,
            "compliance": {k: comp[k] for k in ("score", "fix", "counts")},
            "employees": [employee_dict(e) for e in c.employees.filter(deleted_at__isnull=True)[:200]],
            "requests": [request_dict(r, staff=True) for r in Request.objects.filter(company=c).select_related("service__authority", "service__category", "service__flow", "bundle", "company", "individual", "officer")[:100]],
            "invoices": [invoice_dict(i, detail=False) for i in Invoice.objects.filter(company=c)[:50]],
            "radar": [radar_item(d) for d in radar_documents(company=c, within_days=90)],
            "members": [{"id": m.id, "name": m.user.full_name, "email": m.user.email, "role": m.role, "active": m.is_active} for m in c.memberships.select_related("user")],
        })

    def patch(self, request, pk):
        c = self._c(pk)
        d = request.data
        changed = apply_fields(c, d, ("plan", "notes", "approval_required", "approval_threshold_minor", "city"))
        if "assigned_officer" in d:
            c.assigned_officer = User.objects.filter(pk=d["assigned_officer"], kind="staff").first()
            changed.append("assigned_officer")
        c.save()
        audit("company.staff_updated", request=request, obj=c, fields=changed)
        return Response(company_row(c))


class StaffCompanyComplianceHistory(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.companies.view"

    def get(self, request, pk):
        c = Company.objects.filter(pk=pk).first()
        if c is None:
            raise not_found()
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            days = 90
        return Response(services.compliance_history(company=c, days=days))


class StaffBulkAssignCompanies(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.bulk"

    def post(self, request):
        officer = User.objects.filter(pk=request.data.get("officer"), kind="staff", is_active=True).first()
        ids = request.data.get("companies") or []
        if officer is None or not ids:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"officer": [_("Choose an officer and at least one company.")]})
        n = Company.objects.filter(pk__in=ids).update(assigned_officer=officer)
        audit("company.bulk_assigned", request=request, entity_type="Company", count=n, officer=str(officer))
        return Response({"assigned": n})


class StaffIndividuals(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.companies.view"

    def get(self, request):
        qs = _real(Individual.objects.all(), request)
        if request.query_params.get("q"):
            qs = qs.filter(Q(name__icontains=request.query_params["q"]) | Q(phone__icontains=request.query_params["q"]))
        return paginate(request, list(qs), individual_dict)


class StaffWorkload(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.workload.view"

    def get(self, request):
        from requests_app.models import Request

        out = []
        for u in User.objects.filter(kind="staff", is_active=True, staff_role__in=("officer", "senior_officer", "manager")):
            open_qs = Request.objects.filter(officer=u).exclude(status="done")
            n = open_qs.count()
            out.append({"id": u.id, "name": {"en": u.full_name, "ar": u.full_name_ar or u.full_name}, "role": u.staff_role, "open": n, "capacity": u.capacity,
                        "utilisation_pct": round(100 * n / u.capacity) if u.capacity else None, "breaches": sum(1 for r in open_qs if r.sla_breached),
                        "needs_docs": open_qs.filter(status="needs-docs").count()})
        return Response(sorted(out, key=lambda r: -r["open"]))


class StaffUpsell(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.upsell.view"

    def get(self, request):
        from requests_app.models import Request

        from staffops.models import UpsellDismissal

        hidden = {d.key for d in UpsellDismissal.objects.filter(user=request.user) if d.until is None or d.until >= today()}
        show_hidden = request.query_params.get("show_dismissed") in ("1", "true")
        out = []
        for c in _real(Company.objects.all(), request):
            n = c.employees.filter(deleted_at__isnull=True).exclude(status="exited").count()
            if c.plan == "payg" and n >= 10:
                out.append({"type": "plan_upgrade", "company": c.name, "company_id": c.id, "employees": n, "suggestion": "business-care",
                            "reason": {"en": f"{n} employees on pay-as-you-go: offer Business Care.", "ar": f"{n} موظفاً على الدفع عند الطلب: اعرض باقة رعاية الأعمال."}})
            soon = [d for d in radar_documents(company=c, within_days=30) if not Request.objects.filter(renewal_of=d).exclude(status="done").exists()]
            if soon:
                out.append({"type": "renewal_without_request", "company": c.name, "company_id": c.id, "documents": len(soon),
                            "reason": {"en": f"{len(soon)} documents expire within 30 days with no renewal request.", "ar": f"{len(soon)} مستندات تنتهي خلال 30 يوماً دون طلب تجديد."}})
        for item in out:
            item["key"] = f"{item['type']}:{item['company_id']}"
            item["dismissed"] = item["key"] in hidden
        if not show_hidden:
            out = [i for i in out if not i["dismissed"]]
        return Response({"count": len(out), "items": out})


class StaffUsers(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.access", "*": "staff.users.manage"}

    @staticmethod
    def _d(u: User) -> dict:
        return {"id": u.id, "name": {"en": u.full_name, "ar": u.full_name_ar or u.full_name}, "email": u.email, "role": u.staff_role, "active": u.is_active, "capacity": u.capacity,
                "totp_enabled": u.totp_enabled, "title": {"en": u.title_en, "ar": u.title_ar}}

    def get(self, request):
        return Response([self._d(u) for u in User.objects.filter(kind="staff").order_by("full_name")])

    def post(self, request):
        d = request.data
        require(d, "email", "password", "full_name", "role")
        if d["role"] not in ("officer", "senior_officer", "manager", "finance", "admin"):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"role": [_("Unknown role.")]})
        if User.objects.filter(email__iexact=d["email"]).exists():
            raise APIError("account_exists", _("An account with these details already exists."), 409)
        from accounts.services import _check_password

        _check_password(d["password"])
        u = User.objects.create_staff(d["email"], d["password"], staff_role=d["role"], full_name=d["full_name"], full_name_ar=d.get("full_name_ar", ""))
        audit("staff.created", request=request, obj=u, role=d["role"])
        return Response(self._d(u), status=201)

    def patch(self, request, pk):
        u = User.objects.filter(pk=pk, kind="staff").first()
        if u is None:
            raise not_found()
        for f in ("staff_role", "is_active", "capacity", "full_name", "full_name_ar", "title_en", "title_ar"):
            key = {"staff_role": "role", "is_active": "active"}.get(f, f)
            if key in request.data:
                setattr(u, f, request.data[key])
        u.save()
        audit("staff.updated", request=request, obj=u)
        return Response(self._d(u))
