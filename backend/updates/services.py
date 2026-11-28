"""Government updates: impact analysis, publish with versioned requirements, idempotent fan-out, withdraw, supersede, tracking, reminders."""
from __future__ import annotations

import datetime as dt

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from catalogue import services as cat
from catalogue.models import Service
from core.errors import APIError, conflict
from core.utils import today
from documents import services as docs
from documents.models import Document, DocumentReminder, DocumentRequest
from requests_app import services as rs
from requests_app.models import Request

from .models import FanOutRecord, GovernmentUpdate, RenewalTask, UpdateNotice

AUDIENCES = ("open_requests", "upcoming_renewals", "past_users")


def _owner_key(company, individual) -> str:
    return f"c{company.id}" if company else f"i{individual.id}"


def _services_of(update: GovernmentUpdate) -> list[Service]:
    return [c.service for c in update.changes.select_related("service")]


# ------------------------------------------------------------------------------ impact
def impact(update: GovernmentUpdate, audience: list[str] | None = None, window_days: int | None = None) -> dict:
    """Counts and lists of affected clients BEFORE publishing."""
    audience = audience or ["open_requests"]
    window = window_days if window_days is not None else update.renewal_window_days
    svcs = _services_of(update)
    ids = [s.id for s in svcs]
    clients: dict[str, dict] = {}

    def entry(company, individual) -> dict:
        key = _owner_key(company, individual)
        return clients.setdefault(key, {"type": "company" if company else "individual", "id": (company or individual).id, "name": (company or individual).name,
                                        "open_requests": [], "renewals": [], "past_user": False})

    open_qs = (Request.objects.filter(Q(service_id__in=ids) | Q(items__service_id__in=ids)).exclude(status="done").distinct().select_related("company", "individual"))
    for r in open_qs:
        entry(r.company, r.individual)["open_requests"].append(r.ref)
    renewals = []
    if True:
        horizon = today() + dt.timedelta(days=window)
        renew_docs = (Document.objects.filter(deleted_at__isnull=True, expiry_confirmed=True, expiry_date__lte=horizon, document_type__renewal_service_id__in=ids)
                      .select_related("company", "individual", "document_type", "employee"))
        for d in renew_docs:
            renewals.append({"document_id": d.id, "owner": d.owner_label, "document_type": d.document_type.code, "expiry_date": d.expiry_date})
            entry(d.company, d.individual)["renewals"].append(d.id)
    cutoff = timezone.now() - dt.timedelta(days=365)
    past = Request.objects.filter(Q(service_id__in=ids) | Q(items__service_id__in=ids), opened_at__gte=cutoff).distinct().select_related("company", "individual")
    for r in past:
        entry(r.company, r.individual)["past_user"] = True
    selected = {
        "open_requests": [c for c in clients.values() if c["open_requests"]],
        "upcoming_renewals": [c for c in clients.values() if c["renewals"]],
        "past_users": [c for c in clients.values() if c["past_user"]],
    }
    chosen = {}
    for a in audience:
        for c in selected.get(a, []):
            chosen[f"{c['type']}{c['id']}"] = c
    return {"services": [s.slug for s in svcs], "audience": audience, "renewal_window_days": window,
            "counts": {"open_requests": sum(len(c["open_requests"]) for c in selected["open_requests"]), "clients_with_open_requests": len(selected["open_requests"]),
                       "upcoming_renewals": len(renewals), "clients_with_renewals": len(selected["upcoming_renewals"]), "past_users": len(selected["past_users"]),
                       "clients_selected": len(chosen)},
            "clients": sorted(chosen.values(), key=lambda c: c["name"]), "renewals": renewals}


# ------------------------------------------------------------------------------ publish
@transaction.atomic
def publish(update: GovernmentUpdate, by, audience: list[str] | None = None, window_days: int | None = None, reopen: bool | None = None, request=None) -> dict:
    """Publish once (creates the new requirement versions) and fan out. Calling it again only resumes the fan-out."""
    update = GovernmentUpdate.objects.select_for_update().get(pk=update.pk)
    if update.status in (GovernmentUpdate.WITHDRAWN, GovernmentUpdate.SUPERSEDED):
        raise conflict("update_closed", _("This update was withdrawn or superseded."))
    if update.status == GovernmentUpdate.DRAFT:
        if not update.title_en.strip():
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"title_en": [_("This field is required.")]})
        audience = [a for a in (audience or update.audience or ["open_requests"]) if a in AUDIENCES]
        update.audience = audience
        if window_days is not None:
            update.renewal_window_days = window_days
        if reopen is not None:
            update.reopen_open_requests = reopen
        effective = update.effective_date or today()
        for change in update.changes.select_related("service").prefetch_related("documents"):
            adds = [{"document_type": d.document_type.code, "required": d.required, "instructions_en": d.instructions_en, "instructions_ar": d.instructions_ar,
                     "template_file": d.template_file_id} for d in change.documents.all() if d.action == "add"]
            removes = [d.document_type.code for d in change.documents.all() if d.action == "remove"]
            version = cat.create_version(change.service, effective_from=effective, fee_minor=change.fee_minor, gov_fee_estimate_minor=change.gov_fee_estimate_minor,
                                         days_min=change.days_min, days_max=change.days_max,
                                         extra_step={"en": change.extra_step_en, "ar": change.extra_step_ar} if (change.extra_step_en or change.extra_step_ar) else None,
                                         add_documents=adds, remove_documents=removes, change_note_en=update.title_en[:300], change_note_ar=update.title_ar[:300],
                                         source_update=update, user=by)
            change.version = version
            change.save(update_fields=["version"])
            if change.suspended:
                Service.objects.filter(pk=change.service_id).update(active=False, status_note=f"Suspended: {update.title_en}"[:500])
        update.status, update.published_at, update.published_by = GovernmentUpdate.PUBLISHED, timezone.now(), by
        update.save()
        audit("update.published", actor=by, obj=update, request=request, reference=update.reference_no, audience=audience,
              summary_en=f"Published government update: {update.title_en}", summary_ar=f"نشر تحديث حكومي: {update.title_ar or update.title_en}")
    result = fan_out(update, by)
    return result


def _existing_open_dr(req: Request, doc_type, emp, fam):
    return DocumentRequest.objects.filter(request=req, document_type=doc_type, subject_employee=emp, subject_family=fam).exclude(status__in=["waived"]).first()


@transaction.atomic
def fan_out(update: GovernmentUpdate, by=None) -> dict:
    """Idempotent and resumable: every unit of work is recorded in FanOutRecord before it is performed."""
    stats = {"document_requests": 0, "notices": 0, "renewal_tasks": 0, "notified": 0, "reopened": 0}
    audience = update.audience or ["open_requests"]
    changes = list(update.changes.select_related("service", "version").prefetch_related("documents__document_type"))
    deadline = update.client_deadline
    notified_clients: set[str] = set()

    def mark(key: str) -> bool:
        return FanOutRecord.objects.get_or_create(update=update, key=key)[1]

    def notice(company, individual, reason: str) -> None:
        n, created = UpdateNotice.objects.get_or_create(update=update, company=company, individual=individual, defaults={"reasons": [reason]})
        if created:
            stats["notices"] += 1
        elif reason not in n.reasons:
            n.reasons = [*n.reasons, reason]
            n.save(update_fields=["reasons"])
        k = _owner_key(company, individual)
        if k not in notified_clients and mark(f"notify:{k}"):
            notified_clients.add(k)
            _notify(update, company, individual)
            stats["notified"] += 1

    for change in changes:
        added = [d for d in change.documents.all() if d.action == "add"]
        if "open_requests" in audience:
            reqs = (Request.objects.filter(Q(service=change.service) | Q(items__service=change.service)).exclude(status="done").distinct().select_related("company", "individual"))
            for req in reqs:
                touched = False
                for d in added:
                    subjects = [s for s in req.subjects.all()] if d.document_type.scope == "person" and req.subjects.exists() else [None]
                    for subj in subjects:
                        emp, fam = (subj.employee, subj.family_member) if subj else (None, None)
                        key = f"dr:{req.id}:{d.document_type_id}:{emp.id if emp else 0}:{fam.id if fam else 0}"
                        if not mark(key):
                            continue
                        existing = _existing_open_dr(req, d.document_type, emp, fam)
                        if existing is not None:
                            if deadline and (existing.due_date is None or deadline < existing.due_date):
                                existing.due_date = deadline
                                existing.save(update_fields=["due_date"])
                            continue
                        item = req.items.filter(service=change.service).first() if req.bundle_id else None
                        DocumentRequest.objects.create(request=req, item=item, company=req.company, individual=req.individual, subject_employee=emp, subject_family=fam,
                                                       document_type=d.document_type, required=d.required, source="update", update=update, due_date=deadline,
                                                       instructions_en=d.instructions_en, instructions_ar=d.instructions_ar, template_file=d.template_file,
                                                       note=update.title_en[:300], requested_by=update.published_by)
                        stats["document_requests"] += 1
                        touched = True
                if update.reopen_open_requests and change.version_id and req.service_id == change.service_id and mark(f"reopen:{req.id}"):
                    req.service_version = change.version
                    req.save(update_fields=["service_version", "updated_at"])
                    rs._history(req, "version", by, note=f"v{change.version.number} (update {update.reference_no or update.id})")
                    stats["reopened"] += 1
                if touched or True:
                    rs.refresh_docs_status(req) if (change.blocks_progress or not added) else None
                    if touched and change.blocks_progress:
                        _force_needs_docs(req)
                notice(req.company, req.individual, "open_request")
        if "upcoming_renewals" in audience:
            horizon = today() + dt.timedelta(days=update.renewal_window_days)
            for doc in (Document.objects.filter(deleted_at__isnull=True, expiry_confirmed=True, expiry_date__lte=horizon, document_type__renewal_service=change.service)
                        .select_related("company", "individual")):
                if not mark(f"renewal:{doc.id}"):
                    continue
                _, created = RenewalTask.objects.get_or_create(document=doc, update=update, defaults=dict(
                    company=doc.company, individual=doc.individual, service=change.service, service_version=change.version, due_on=doc.expiry_date))
                stats["renewal_tasks"] += int(created)
                notice(doc.company, doc.individual, "renewal")
    if "past_users" in audience:
        cutoff = timezone.now() - dt.timedelta(days=365)
        ids = [c.service_id for c in changes]
        for req in Request.objects.filter(Q(service_id__in=ids) | Q(items__service_id__in=ids), opened_at__gte=cutoff).distinct().select_related("company", "individual"):
            notice(req.company, req.individual, "past_user")
    update.fanout_completed_at = timezone.now()
    update.save(update_fields=["fanout_completed_at"])
    audit("update.fanned_out", actor=by, obj=update, **stats)
    return stats


def _force_needs_docs(req: Request) -> None:
    if req.status in ("in-progress", "waiting", "ready") and req.approval_status != "pending":
        old = req.status
        req.status = "needs-docs"
        req.save(update_fields=["status", "updated_at"])
        rs._history(req, "status", None, from_status=old, to_status="needs-docs", note="government update")


def _notify(update: GovernmentUpdate, company, individual) -> None:
    from notifications.services import notify_owner

    link = f"/updates/{update.id}"
    notify_owner(company=company, individual=individual, roles=("owner", "admin", "hr", "manager"), kind="update", tone="warn" if update.severity != "info" else "info",
                 title_en=f"Government update: {update.title_en}", title_ar=f"تحديث حكومي: {update.title_ar or update.title_en}",
                 body_en=(update.body_en or "")[:300], body_ar=(update.body_ar or update.body_en or "")[:300], link=link, dedupe_key=f"upd-{update.pk}",
                 template_key="generic", template_ctx={"title": update.title_en, "body": (update.body_en or "")[:300], "link": link})


# ------------------------------------------------------------------------------ withdraw / supersede
def _void_versions(update: GovernmentUpdate) -> None:
    for change in update.changes.select_related("version", "service"):
        if change.version_id:
            cat.void_version(change.version)
        if change.suspended:
            Service.objects.filter(pk=change.service_id).update(active=True, status_note="")


@transaction.atomic
def withdraw(update: GovernmentUpdate, by, reason: str, request=None) -> GovernmentUpdate:
    if update.status != GovernmentUpdate.PUBLISHED:
        raise conflict("update_not_published", _("Only a published update can be withdrawn."))
    if not reason.strip():
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"reason": [_("A reason is required.")]})
    update.status, update.withdrawn_at, update.withdrawn_reason = GovernmentUpdate.WITHDRAWN, timezone.now(), reason[:400]
    update.save()
    _void_versions(update)
    n = 0
    for dr in update.document_requests.filter(status__in=["requested", "rejected"]):
        docs.waive(dr, by, f"Update withdrawn: {reason}"[:400])
        n += 1
    audit("update.withdrawn", actor=by, obj=update, request=request, reason=reason, waived=n)
    return update


@transaction.atomic
def supersede(old: GovernmentUpdate, new: GovernmentUpdate, by, request=None) -> GovernmentUpdate:
    if old.status != GovernmentUpdate.PUBLISHED or new.status != GovernmentUpdate.PUBLISHED or old.pk == new.pk:
        raise conflict("update_not_published", _("Both updates must be published and different."))
    old.status, old.superseded_by = GovernmentUpdate.SUPERSEDED, new
    old.save()
    _void_versions(old)
    # requested documents of the old update that the new one does not ask for are waived
    keep = set(DocumentRequest.objects.filter(update=new).values_list("request_id", "document_type_id"))
    for dr in old.document_requests.filter(status__in=["requested", "rejected"]):
        if (dr.request_id, dr.document_type_id) not in keep:
            docs.waive(dr, by, "Superseded by a newer update")
    audit("update.superseded", actor=by, obj=old, request=request, superseded_by=new.pk)
    return old


# ------------------------------------------------------------------------------ tracker, reminders
def tracker(update: GovernmentUpdate) -> dict:
    drs = list(update.document_requests.select_related("company", "individual", "document_type", "request"))
    by_client: dict[str, dict] = {}
    totals = {"requested": 0, "uploaded": 0, "under_review": 0, "approved": 0, "rejected": 0, "waived": 0, "overdue": 0}
    for dr in drs:
        c = by_client.setdefault(_owner_key(dr.company, dr.individual), {"type": "company" if dr.company_id else "individual", "id": (dr.company or dr.individual).id,
                                                                          "name": (dr.company or dr.individual).name, "requests": {}, "overdue": 0, "complete": True})
        r = c["requests"].setdefault(dr.request.ref if dr.request_id else "-", [])
        r.append({"id": dr.id, "document_type": dr.document_type.code, "status": dr.status, "due_date": dr.due_date, "overdue": dr.overdue})
        totals[dr.status] += 1
        if dr.overdue:
            c["overdue"] += 1
            totals["overdue"] += 1
        if dr.status not in ("approved", "waived"):
            c["complete"] = False
    return {"update": update.id, "status": update.status, "deadline": update.client_deadline, "totals": totals,
            "clients": sorted(by_client.values(), key=lambda c: (c["complete"], -c["overdue"], c["name"])),
            "clients_complete": sum(1 for c in by_client.values() if c["complete"]), "clients_total": len(by_client)}


def remind(update: GovernmentUpdate, by=None, only_overdue: bool = False) -> int:
    from notifications.services import notify_owner

    n = 0
    for dr in update.document_requests.filter(status__in=["requested", "rejected"]).select_related("company", "individual", "document_type", "request"):
        if only_overdue and not dr.overdue:
            continue
        link = docs.upload_link_for(dr, by)
        n += notify_owner(company=dr.company, individual=dr.individual, roles=("owner", "admin", "hr"), kind="document", tone="warn",
                          title_en=f"Reminder: {dr.document_type.name_en}", title_ar=f"تذكير: {dr.document_type.name_ar}", link=link,
                          dedupe_key=f"remind-{dr.pk}-{today().isoformat()}", template_key="document_reminder",
                          template_ctx={"doc": dr.document_type.name_en, "ref": dr.request.ref if dr.request_id else "", "date": dr.due_date.isoformat() if dr.due_date else "", "link": link})
    audit("update.reminders_sent", actor=by, obj=update, count=n)
    return n


def send_deadline_reminders(on: dt.date | None = None) -> dict:
    """Scheduled job (idempotent): reminders before a deadline, then overdue notices and one escalation to the officer."""
    from notifications.services import notify, notify_owner

    on = on or today()
    out = {"before": 0, "overdue": 0, "escalated": 0}
    for dr in (DocumentRequest.objects.filter(status__in=["requested", "rejected"], due_date__isnull=False).select_related("company", "individual", "document_type", "request__officer")):
        left = (dr.due_date - on).days
        kind = None
        if left < 0:
            kind = "overdue"
        elif left in settings.DOCUMENT_REMINDER_DAYS:
            kind = f"before_{left}"
        if kind is None:
            continue
        _, created = DocumentReminder.objects.get_or_create(document_request=dr, kind=kind)
        if not created:
            continue
        link = docs.upload_link_for(dr)
        notify_owner(company=dr.company, individual=dr.individual, roles=("owner", "admin", "hr"), kind="document", tone="bad" if left < 0 else "warn",
                     title_en=f"{'Overdue' if left < 0 else 'Reminder'}: {dr.document_type.name_en}", title_ar=f"{'متأخر' if left < 0 else 'تذكير'}: {dr.document_type.name_ar}", link=link,
                     dedupe_key=f"rem-{dr.pk}-{kind}", template_key="document_reminder",
                     template_ctx={"doc": dr.document_type.name_en, "ref": dr.request.ref if dr.request_id else "", "date": dr.due_date.isoformat(), "link": link})
        out["overdue" if left < 0 else "before"] += 1
        if left < 0 and dr.request_id and dr.request.officer_id and DocumentReminder.objects.get_or_create(document_request=dr, kind="escalated")[1]:
            notify(dr.request.officer, "document", tone="bad", title_en=f"Overdue document on {dr.request.ref}", title_ar=f"مستند متأخر على الطلب {dr.request.ref}",
                   body_en=f"{dr.document_type.name_en} was due {dr.due_date}", body_ar=f"{dr.document_type.name_ar} كان مستحقاً في {dr.due_date}", link=f"/staff/requests/{dr.request.ref}",
                   dedupe_key=f"esc-dr-{dr.pk}", channels=("in_app",))
            out["escalated"] += 1
    return out
