"""Reports. Client reports are scoped to the acting company; staff reports cover everything (demo data excluded unless asked)."""
from __future__ import annotations

import datetime as dt
from collections import defaultdict

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncMonth
from django.utils.translation import gettext as _
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from billing.models import Invoice
from clients import services as client_services
from clients.models import Company
from core.errors import APIError
from core.permissions import HasPermission
from core.tenancy import get_context
from core.utils import csv_response, today
from notifications.expiry import radar_documents, radar_item
from requests_app.models import Request


def _month_range(value: str | None) -> tuple[dt.date, dt.date]:
    if value:
        try:
            y, m = value.split("-")
            start = dt.date(int(y), int(m), 1)
        except (ValueError, TypeError):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"month": [_("Use the format YYYY-MM.")]})
    else:
        start = today().replace(day=1)
    end = (start.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    return start, end


def _owner_q(ctx) -> Q:
    return Q(company=ctx.company) if ctx.company else Q(individual=ctx.individual)


def _emit(request, name: str, header: list[str], rows: list[list], payload: dict):
    if request.query_params.get("format") == "csv":
        return csv_response(f"{name}.csv", header, rows)
    return Response(payload)


class ClientReport(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "reports.view"


class MonthlyCompliance(ClientReport):
    """Monthly compliance report: score, fix list, requests of the month, calendar of the next 90 days."""

    def get(self, request):
        ctx = get_context(request)
        if ctx.company is None:
            raise APIError("company_required", _("Send the X-Company-Id header to act as a company."), 400)
        start, end = _month_range(request.query_params.get("month"))
        comp = client_services.compliance(company=ctx.company)
        month_reqs = Request.objects.filter(company=ctx.company, opened_at__date__gte=start, opened_at__date__lt=end)
        paid = Invoice.objects.filter(company=ctx.company, status="paid", paid_at__date__gte=start, paid_at__date__lt=end)
        calendar = [radar_item(d) for d in radar_documents(company=ctx.company, within_days=90)]
        payload = {"month": start.strftime("%Y-%m"), "company": ctx.company.name, "score": comp["score"], "fix": comp["fix"], "counts": comp["counts"],
                   "requests_opened": month_reqs.count(), "requests_completed": Request.objects.filter(company=ctx.company, closed_at__date__gte=start, closed_at__date__lt=end).count(),
                   "spent_minor": paid.aggregate(n=Sum("total_minor"))["n"] or 0, "calendar_90_days": calendar}
        rows = [[c["owner"], c["document_type"], c["expiry_date"], c["days_left"], c["urgency"]] for c in calendar]
        return _emit(request, f"compliance-{payload['month']}", ["owner", "document", "expiry_date", "days_left", "urgency"], rows, payload)


class CostPerEmployee(ClientReport):
    def get(self, request):
        ctx = get_context(request)
        if ctx.company is None:
            raise APIError("company_required", _("Send the X-Company-Id header to act as a company."), 400)
        per: dict[int, dict] = defaultdict(lambda: {"requests": 0, "total_minor": 0})
        names: dict[int, str] = {}
        for r in Request.objects.filter(company=ctx.company).prefetch_related("subjects__employee"):
            subs = [s for s in r.subjects.all() if s.employee_id]
            for s in subs:
                per[s.employee_id]["requests"] += 1
                per[s.employee_id]["total_minor"] += r.total_minor // max(1, len(subs))
                names[s.employee_id] = s.employee.name
        rows = [{"employee_id": k, "name": names[k], **v} for k, v in sorted(per.items(), key=lambda kv: -kv[1]["total_minor"])]
        total = sum(r["total_minor"] for r in rows)
        payload = {"employees": rows, "total_minor": total, "average_minor": round(total / len(rows)) if rows else 0}
        return _emit(request, "cost-per-employee", ["employee", "requests", "total_qar"], [[r["name"], r["requests"], r["total_minor"] / 100] for r in rows], payload)


class RequestsPerMonth(ClientReport):
    def get(self, request):
        ctx = get_context(request)
        qs = Request.objects.filter(_owner_q(ctx)).annotate(m=TruncMonth("opened_at")).values("m").annotate(n=Count("id"), spend=Sum("fee_minor") + Sum("gov_fee_minor") - Sum("discount_minor")).order_by("m")
        rows = [{"month": r["m"].strftime("%Y-%m"), "requests": r["n"], "total_minor": r["spend"] or 0} for r in qs]
        return _emit(request, "requests-per-month", ["month", "requests", "total_qar"], [[r["month"], r["requests"], r["total_minor"] / 100] for r in rows], {"months": rows})


# ------------------------------------------------------------------------------ staff
class StaffReport(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.reports.view"

    def exclude_demo(self, request) -> Q:
        if request.query_params.get("include_demo") in ("1", "true"):
            return Q()
        return Q(company__is_demo=False) | Q(individual__is_demo=False)


class StaffRevenue(StaffReport):
    def get(self, request):
        base = Invoice.objects.filter(status="paid").filter(self.exclude_demo(request))
        by_month: dict = defaultdict(lambda: {"fee_minor": 0, "gov_fee_minor": 0})
        by_service: dict = defaultdict(int)
        for inv in base.prefetch_related("lines"):
            m = (inv.paid_at or inv.created_at).strftime("%Y-%m")
            for l in inv.lines.all():
                if l.kind == "gov_fee":
                    by_month[m]["gov_fee_minor"] += l.amount_minor
                else:
                    by_month[m]["fee_minor"] += l.amount_minor
                    by_service[l.description_en.replace(" (our fee)", "")] += l.amount_minor if l.kind == "service_fee" else 0
        months = [{"month": k, **v, "total_minor": v["fee_minor"] + v["gov_fee_minor"]} for k, v in sorted(by_month.items())]
        services = [{"service": k, "fee_minor": v} for k, v in sorted(by_service.items(), key=lambda kv: -kv[1]) if v]
        return _emit(request, "revenue", ["month", "our_fee_qar", "gov_fee_qar"], [[m["month"], m["fee_minor"] / 100, m["gov_fee_minor"] / 100] for m in months], {"months": months, "by_service": services})


class StaffSla(StaffReport):
    def get(self, request):
        qs = Request.objects.filter(self.exclude_demo(request)).select_related("officer")
        closed = qs.filter(status="done", closed_at__isnull=False, sla_due_date__isnull=False)
        per: dict = defaultdict(lambda: {"closed": 0, "on_time": 0})
        for r in closed:
            k = r.officer.full_name if r.officer_id else "-"
            per[k]["closed"] += 1
            per[k]["on_time"] += int(r.closed_at.date() <= r.sla_due_date)
        officers = [{"officer": k, **v, "on_time_pct": round(100 * v["on_time"] / v["closed"]) if v["closed"] else None} for k, v in per.items()]
        opened = qs.exclude(status="done")
        breached = [r.ref for r in opened if r.sla_breached]
        total_closed = sum(o["closed"] for o in officers)
        return Response({"officers": officers, "open": opened.count(), "breached_open": breached, "on_time_pct": round(100 * sum(o["on_time"] for o in officers) / total_closed) if total_closed else None})


class StaffSatisfaction(StaffReport):
    def get(self, request):
        rated = Request.objects.filter(rating__isnull=False).filter(self.exclude_demo(request))
        dist = {n: rated.filter(rating=n).count() for n in range(1, 6)}
        total = sum(dist.values())
        promoters, detractors = dist[5] + dist[4] * 0, dist[1] + dist[2] + dist[3]
        return Response({"count": total, "average": round(rated.aggregate(a=Avg("rating"))["a"] or 0, 2), "distribution": dist,
                         "nps": round(100 * (promoters - detractors) / total) if total else None, "nps_note": "5 stars = promoter, 1-3 = detractor, 4 = passive"})


class StaffFunnel(StaffReport):
    def get(self, request):
        from partners.models import ContactInquiry

        companies = Company.objects.filter(is_demo=False) if request.query_params.get("include_demo") not in ("1", "true") else Company.objects.all()
        with_req = companies.filter(requests__isnull=False).distinct().count()
        with_paid = companies.filter(invoices__status="paid").distinct().count()
        stages = {n: Request.objects.filter(stage=n).filter(self.exclude_demo(request)).count() for n in range(1, 7)}
        return Response({"inquiries": ContactInquiry.objects.count(), "companies_signed_up": companies.count(), "companies_with_request": with_req, "companies_paid": with_paid, "requests_by_stage": stages})


class StaffCompanyCompliance(StaffReport):
    def get(self, request):
        company = Company.objects.filter(pk=request.query_params.get("company")).first()
        if company is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"company": [_("Choose a company.")]})
        comp = client_services.compliance(company=company)
        return Response({"company": company.name, "score": comp["score"], "fix": comp["fix"], "counts": comp["counts"], "issues": comp["issues"]})
