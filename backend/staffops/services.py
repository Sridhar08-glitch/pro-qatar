"""Lifecycle report and campaigns for the staff lifecycle screen."""
from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from catalogue import services as cat
from catalogue.models import LifecycleStage
from catalogue.serializers import bi
from clients.models import Company, Employee
from core.errors import APIError, conflict
from notifications.services import company_recipients, notify

from .models import LifecycleCampaign


def _companies(include_demo: bool):
    qs = Company.objects.filter(is_active=True)
    return qs if include_demo else qs.filter(is_demo=False)


def _stage_services(stage: LifecycleStage):
    return [i.service for i in stage.items.select_related("service") if i.service.active]


def stage_audience(stage: LifecycleStage, include_demo: bool = False) -> dict:
    """Who is in this stage. Employee stages: employees whose lifecycle phase is the stage. Company stages: companies that never ordered the stage's services."""
    from requests_app.models import Request

    companies = _companies(include_demo)
    if stage.kind == "employee":
        emps = Employee.objects.filter(company__in=companies, deleted_at__isnull=True, lifecycle_phase=stage.slug).exclude(status="exited")
        return {"clients": emps.count(), "company_ids": set(emps.values_list("company_id", flat=True))}
    services = _stage_services(stage)
    used = set(Request.objects.filter(company__in=companies).filter(Q(service__in=services) | Q(items__service__in=services)).values_list("company_id", flat=True))
    free = set(companies.values_list("id", flat=True)) - used
    return {"clients": len(used), "company_ids": free, "customers": len(used)}


def lifecycle_report(include_demo: bool = False) -> dict:
    from requests_app.models import Request

    out = []
    for stage in LifecycleStage.objects.prefetch_related("items__service"):
        services = _stage_services(stage)
        fees = {s.slug: cat.version_on(s).fee_minor for s in services}
        priced = [v for v in fees.values() if v is not None]
        aud = stage_audience(stage, include_demo)
        fee_sum = sum(priced)
        # employee stage: every employee in the phase needs the stage's services; company stage: companies that never ordered them
        prospects = aud["clients"] if stage.kind == "employee" else len(aud["company_ids"])
        orders = Request.objects.filter(Q(service__in=services) | Q(items__service__in=services)).distinct().count()
        out.append({"id": stage.slug, "kind": stage.kind, "name": bi(stage, "name"), "clients": aud["clients"], "companies": len(aud["company_ids"]) if stage.kind == "employee" else aud.get("customers"),
                    "prospects": prospects, "our_fee_per_client_minor": fee_sum, "unpriced_services": len(services) - len(priced), "potential_revenue_minor": prospects * fee_sum,
                    "services": [{"id": s.slug, "name": bi(s, "name"), "our_fee_minor": fees[s.slug]} for s in services], "orders": orders,
                    "basis": {"en": "Employees in this phase x our fees for the stage's priced services" if stage.kind == "employee"
                              else "Companies that never ordered a stage service x our fees for the stage's priced services",
                              "ar": "الموظفون في هذه المرحلة × أتعابنا للخدمات المسعّرة في المرحلة" if stage.kind == "employee"
                              else "الشركات التي لم تطلب أي خدمة من المرحلة × أتعابنا للخدمات المسعّرة في المرحلة"}})
    return {"currency": "QAR", "include_demo": include_demo, "stages": out,
            "total_potential_revenue_minor": sum(s["potential_revenue_minor"] for s in out if s["kind"] == "employee") + sum(s["potential_revenue_minor"] for s in out if s["kind"] == "company")}


def campaign_recipients(c: LifecycleCampaign, include_demo: bool = False) -> list[tuple]:
    stage = LifecycleStage.objects.filter(kind=c.kind, slug=c.stage_slug).first()
    if stage is None:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"stage": [_("Unknown lifecycle stage.")]})
    aud = stage_audience(stage, include_demo)
    roles = ("owner", "admin", "hr") if c.kind == "employee" else ("owner", "admin")
    out = []
    for company in Company.objects.filter(pk__in=aud["company_ids"]):
        for user in company_recipients(company, roles):
            out.append((user, company))
    return out


def send_campaign(c: LifecycleCampaign, by, include_demo: bool = False, dry_run: bool = False, request=None) -> dict:
    if c.status == LifecycleCampaign.SENT:
        raise conflict("campaign_sent", _("This campaign was already sent."))
    rows = campaign_recipients(c, include_demo)
    if dry_run:
        return {"dry_run": True, "recipients": len(rows), "companies": len({co.pk for _u, co in rows})}
    n = 0
    for user, company in rows:
        if notify(user, "system", tone="info", title_en=c.title_en, title_ar=c.title_ar or c.title_en, body_en=c.body_en, body_ar=c.body_ar or c.body_en, company=company,
                  link=f"/catalogue/services/{c.service.slug}" if c.service_id else "", dedupe_key=f"campaign-{c.pk}-{user.pk}-{company.pk}", channels=("in_app", "email")):
            n += 1
    c.status, c.sent_at, c.sent_by, c.recipients = LifecycleCampaign.SENT, timezone.now(), by, n
    c.save()
    audit("lifecycle.campaign_sent", actor=by, obj=c, request=request, recipients=n, stage=c.stage_slug, kind=c.kind)
    return {"dry_run": False, "recipients": n, "companies": len({co.pk for _u, co in rows})}
