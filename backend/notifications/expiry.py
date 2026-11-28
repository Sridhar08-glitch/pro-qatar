"""Expiry Radar: alerts at 90/60/30/7 days and on expiry (once per threshold), renewal requests, staff digest."""
from __future__ import annotations

import datetime as dt

from django.conf import settings
from django.utils.translation import gettext as _

from audit.services import log as audit
from catalogue.models import DocumentType
from core.errors import APIError
from core.utils import today
from documents.models import Document

from .models import ExpiryAlert, ReminderSetting
from .services import get_prefs, notify, notify_staff


def bucket_for(days_left: int) -> int:
    """0 = expired, otherwise the tightest threshold already crossed (90, 60, 30 or 7); -1 = not yet in the radar."""
    if days_left < 0:
        return 0
    for t in sorted(settings.EXPIRY_THRESHOLDS):
        if days_left <= t:
            return t
    return -1


def radar_documents(company=None, individual=None, within_days: int = 90, employee=None):
    qs = Document.objects.filter(deleted_at__isnull=True, expiry_confirmed=True, expiry_date__isnull=False,
                                 expiry_date__lte=today() + dt.timedelta(days=within_days)).select_related("document_type", "employee", "family_member", "company", "individual")
    if company is not None:
        qs = qs.filter(company=company)
    if individual is not None:
        qs = qs.filter(individual=individual)
    if employee is not None:
        qs = qs.filter(employee=employee)
    return qs.order_by("expiry_date")


def radar_item(d: Document, on: dt.date | None = None) -> dict:
    left = (d.expiry_date - (on or today())).days
    t = d.document_type
    urgency = "expired" if left < 0 else "d7" if left <= 7 else "d30" if left <= 30 else "d60" if left <= 60 else "d90"
    return {"document_id": d.id, "document_type": t.code, "name": {"en": t.name_en, "ar": t.name_ar}, "owner": d.owner_label, "employee_id": d.employee_id,
            "family_member_id": d.family_member_id, "expiry_date": d.expiry_date, "days_left": left, "urgency": urgency,
            "renewal_service": t.renewal_service.slug if t.renewal_service_id else None, "renewable": t.renewal_service_id is not None}


def reminder_maps() -> dict:
    """Bulk load the per-target settings: ``{"document": {id: row}, "employee": {...}, "family_member": {...}}``."""
    maps: dict = {"document": {}, "employee": {}, "family_member": {}}
    for r in ReminderSetting.objects.all():
        for kind in maps:
            if getattr(r, f"{kind}_id"):
                maps[kind][getattr(r, f"{kind}_id")] = r
    return maps


def resolve_reminder(doc: Document, maps: dict | None = None) -> dict:
    """Effective setting for a document: ``{"enabled", "lead_days" (None = use each user's account preference), "source"}``."""
    maps = maps if maps is not None else reminder_maps()
    chain = [("document", doc.id)]
    if doc.family_member_id:
        chain.append(("family_member", doc.family_member_id))
    if doc.employee_id:
        chain.append(("employee", doc.employee_id))
    for kind, pk in chain:
        row = maps[kind].get(pk)
        if row is None:
            continue
        if not row.enabled:
            return {"enabled": False, "lead_days": None, "source": kind}
        if row.lead_days:
            return {"enabled": True, "lead_days": sorted(row.lead_days, reverse=True), "source": kind}
    return {"enabled": True, "lead_days": None, "source": "account"}


def next_reminder(doc: Document, lead_days: list[int], on: dt.date | None = None) -> dict | None:
    """The next date a lead-day alert fires for this document (None when there is no confirmed expiry or nothing is left)."""
    if doc.expiry_date is None or not doc.expiry_confirmed:
        return None
    on = on or today()
    for t in sorted(lead_days, reverse=True):
        when = doc.expiry_date - dt.timedelta(days=t)
        if when >= on:
            return {"days_before": t, "date": when}
    if doc.expiry_date >= on:
        return {"days_before": 0, "date": doc.expiry_date}
    return None


def remind_now(doc: Document, *, by=None, request=None, staff: bool = False) -> dict:
    """Send a reminder about this document right now to its owners (in-app plus their chosen channels). At most once per hour per person."""
    from django.utils import timezone

    on = today()
    what_en, what_ar = doc.document_type.name_en, doc.document_type.name_ar
    link = f"{settings.FRONTEND_BASE_URL}/renew/{doc.id}"
    stamp = timezone.now().strftime("%Y%m%d%H")
    left = (doc.expiry_date - on).days if doc.expiry_date else None
    recipients = _recipients(doc)
    sent = 0
    for user in recipients:
        key = f"remind-{doc.pk}-{user.pk}-{stamp}"
        if left is None:
            title_en, title_ar = f"Reminder: {doc.owner_label}: {what_en}", f"تذكير: {doc.owner_label}: {what_ar}"
            kw = {"template_key": "generic"}
        elif left < 0:
            title_en, title_ar = f"{doc.owner_label}: {what_en} has expired", f"{doc.owner_label}: انتهت {what_ar}"
            kw = {"template_key": "expired_alert", "template_ctx": {"what": what_en if user.language != "ar" else what_ar, "owner": doc.owner_label, "date": doc.expiry_date.isoformat(), "link": link}}
        else:
            title_en, title_ar = f"{doc.owner_label}: {what_en} expires in {left} days", f"{doc.owner_label}: تنتهي {what_ar} بعد {left} يوماً"
            kw = {"template_key": "expiry_alert", "template_ctx": {"what": what_en if user.language != "ar" else what_ar, "owner": doc.owner_label, "days": left, "date": doc.expiry_date.isoformat(), "link": link}}
        if notify(user, "expiry", tone="bad" if left is not None and left <= 7 else "warn", title_en=title_en, title_ar=title_ar, link=link, company=doc.company,
                  dedupe_key=key, channels=("in_app", "email", "whatsapp", "sms"), data={"document_id": doc.pk, "manual": True}, **kw):
            sent += 1
    audit("expiry.reminder_sent", actor=by, obj=doc, request=request, company=doc.company, recipients=len(recipients), sent=sent, by_staff=staff)
    return {"recipients": len(recipients), "sent": sent, "already_sent_recently": bool(recipients) and sent == 0}


def _recipients(doc: Document):
    from .services import owner_recipients

    return owner_recipients(doc.company, doc.individual, roles=("owner", "admin", "hr"))


def send_expiry_alerts(on: dt.date | None = None) -> dict:
    """Idempotent: one ExpiryAlert per (document, expiry date, threshold). Re-running the same day creates nothing new."""
    on = on or today()
    out = {"alerts": 0, "notifications": 0}
    docs = (Document.objects.filter(deleted_at__isnull=True, expiry_confirmed=True, expiry_date__isnull=False, expiry_date__lte=on + dt.timedelta(days=max(settings.EXPIRY_THRESHOLDS)))
            .select_related("document_type", "employee", "family_member", "company", "individual"))
    maps = reminder_maps()
    for doc in docs:
        left = (doc.expiry_date - on).days
        bucket = bucket_for(left)
        if bucket < 0:
            continue
        setting = resolve_reminder(doc, maps)
        if not setting["enabled"]:
            continue  # muted for this document / person: nothing is recorded, so un-muting alerts at the current threshold
        if bucket and setting["lead_days"] is not None and bucket not in setting["lead_days"]:
            continue  # this threshold is not one of the document's own lead days
        alert, created = ExpiryAlert.objects.get_or_create(document=doc, expiry_date=doc.expiry_date, threshold=bucket)
        if not created:
            continue
        out["alerts"] += 1
        what_en, what_ar = doc.document_type.name_en, doc.document_type.name_ar
        link = f"{settings.FRONTEND_BASE_URL}/renew/{doc.id}"
        for user in _recipients(doc):
            prefs = get_prefs(user)
            if bucket and setting["lead_days"] is None and prefs.lead_days and bucket not in prefs.lead_days:
                continue
            if left < 0:
                title_en, title_ar, key = f"{doc.owner_label}: {what_en} has expired", f"{doc.owner_label}: انتهت {what_ar}", f"expiry-{doc.pk}-{doc.expiry_date}-0"
                tmpl = "expired_alert"
            else:
                title_en, title_ar = f"{doc.owner_label}: {what_en} expires in {left} days", f"{doc.owner_label}: تنتهي {what_ar} بعد {left} يوماً"
                key, tmpl = f"expiry-{doc.pk}-{doc.expiry_date}-{bucket}", "expiry_alert"
            if notify(user, "expiry", tone="bad" if bucket in (0, 7) else "warn", title_en=title_en, title_ar=title_ar, link=link, company=doc.company, dedupe_key=key,
                      channels=("in_app", "email", "whatsapp", "sms"), template_key=tmpl,
                      template_ctx={"what": what_en if user.language != "ar" else what_ar, "owner": doc.owner_label, "days": left, "date": doc.expiry_date.isoformat(), "link": link}):
                out["notifications"] += 1
    return out


def staff_digest(on: dt.date | None = None) -> dict:
    """Who to call today: expired and expiring within 7 days across all clients, grouped by owner company."""
    on = on or today()
    groups: dict[str, dict] = {}
    for d in radar_documents(within_days=7):
        owner = d.company or d.individual
        g = groups.setdefault(f"{'c' if d.company_id else 'i'}{owner.id}", {"client": owner.name, "type": "company" if d.company_id else "individual", "id": owner.id,
                                                                            "phone": getattr(owner, "contact_phone", "") or getattr(owner, "phone", ""), "items": []})
        g["items"].append(radar_item(d, on))
    rows = sorted(groups.values(), key=lambda g: min(i["days_left"] for i in g["items"]))
    return {"date": on, "clients": rows, "documents": sum(len(g["items"]) for g in rows)}


def send_staff_digest(on: dt.date | None = None) -> int:
    from accounts.models import User

    digest = staff_digest(on)
    if not digest["documents"]:
        return 0
    staff = User.objects.filter(kind="staff", is_active=True, staff_role__in=("officer", "senior_officer", "manager"))
    names = ", ".join(g["client"] for g in digest["clients"][:5])
    return notify_staff([u for u in staff if get_prefs(u).digest], "expiry", tone="warn", title_en=f"Who to call today: {len(digest['clients'])} clients", title_ar=f"من نتصل به اليوم: {len(digest['clients'])} عملاء",
                        body_en=names, body_ar=names, link="/staff/expiry", dedupe_key=f"digest-{digest['date']}", channels=("in_app",))


def renew_document(doc: Document, user, owner: dict, role: str = "", request=None):
    """One-click renewal: opens a request for the document's renewal service, pre-filled with the person and the document."""
    from requests_app import services as rs

    t: DocumentType = doc.document_type
    if t.renewal_service_id is None:
        raise APIError("no_renewal_service", _("This document cannot be renewed online."), 409)
    subjects = []
    if doc.employee_id:
        subjects = [{"employee": doc.employee}]
    elif doc.family_member_id:
        subjects = [{"family_member": doc.family_member}]
    req = rs.create_request(owner=owner, created_by=user, service=t.renewal_service, subjects=subjects, renewal_of=doc, role=role, request=request,
                            note=f"Renewal of {t.name_en} expiring {doc.expiry_date}")
    from updates.models import RenewalTask

    RenewalTask.objects.filter(document=doc, status__in=["open", "requested"]).update(status="requested", request=req)
    audit("expiry.renew_requested", actor=user, obj=req, request=request, company=doc.company, document=doc.pk)
    return req
