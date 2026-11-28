"""Request workflow: creation, stage rules, approvals, assignment, messages, delivery, stuck detection."""
from __future__ import annotations

import datetime as dt
import secrets

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from billing import services as billing
from catalogue import services as cat
from catalogue.models import Bundle, Service
from core.errors import APIError, conflict
from core.models import Counter
from core.utils import today
from documents import services as docs

from .models import (OPEN_STATUSES, Approval, Delivery, Message, MessageAttachment, Request, RequestItem, RequestSubject, StageHistory)

CREDIT_PLANS = ("business-care", "enterprise")
DEFAULT_RULES = {"docs_required_before_stage": 3, "payment_required_before_stage": 3, "payment_required_before_stage_credit": 6,
                 "receipts_required_before_stage": 6, "approval_required_before_stage": 2}
STAGE_STATUS = {1: "in-progress", 2: "in-progress", 3: "in-progress", 4: "waiting", 5: "ready", 6: "done"}


def next_reference() -> str:
    return f"PQ-{Counter.next('request-ref', start=24800)}"


def rules_for(service: Service | None) -> dict:
    return {**DEFAULT_RULES, **((service.flow.rules if service else {}) or {})}


# ------------------------------------------------------------------------------ history / notifications
def _history(req, kind, by=None, item=None, **kw) -> StageHistory:
    return StageHistory.objects.create(request=req, item=item, kind=kind, by=by if getattr(by, "pk", None) else None, **kw)


def _stage_label(req: Request, stage: int) -> dict:
    flow = (req.service or req.bundle.items.first().service).flow
    st = flow.stages.filter(number=stage).first()
    return {"en": st.label_en if st else str(stage), "ar": st.label_ar if st else str(stage)}


def _notify_client(req: Request, tone: str, title_en: str, title_ar: str, body_en: str = "", body_ar: str = "", key: str = "", channels=("in_app", "email", "whatsapp")) -> None:
    from notifications.services import notify_owner

    notify_owner(company=req.company, individual=req.individual, roles=("owner", "admin", "hr", "manager"), kind="request", tone=tone, title_en=title_en, title_ar=title_ar,
                 body_en=body_en, body_ar=body_ar, link=f"/requests/{req.ref}", dedupe_key=key or f"req-{req.pk}-{timezone.now():%Y%m%d%H%M%S%f}", channels=channels)


def owner_name(req: Request) -> str:
    return (req.company or req.individual).name


# ------------------------------------------------------------------------------ creation
def _pick_officer(company=None, individual=None):
    from accounts.models import User

    assigned = (company.assigned_officer if company else individual.assigned_officer) if (company or individual) else None
    if assigned is not None and assigned.is_active:
        return assigned
    return (User.objects.filter(kind="staff", staff_role__in=("officer", "senior_officer"), is_active=True)
            .annotate(open=Count("handled_requests", filter=~Q(handled_requests__status="done"))).order_by("open", "id").first())


def _eta(days_max: int | None) -> dt.date | None:
    return today() + dt.timedelta(days=days_max) if days_max is not None else None


@transaction.atomic
def create_request(
    *, owner: dict, created_by, service: Service | None = None, bundle: Bundle | None = None, subjects: list[dict] | None = None, quantity: int | None = None,
    note: str = "", priority: str = "normal", delivery: dict | None = None, renewal_of=None, role: str = "", demo_fees: bool = False, request=None,
) -> Request:
    """Open a request for a service or a bundle (one request, sub-items, one estimate, one invoice)."""
    company, individual = owner.get("company"), owner.get("individual")
    if (service is None) == (bundle is None):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"service": [_("Choose a service or a bundle.")]})
    services = [service] if service else [i.service for i in bundle.items.select_related("service")]
    for s in services:
        if not s.active or s.lifecycle_status == "discontinued":
            raise APIError("service_unavailable", _("This service is not available."), 409)
        if (company and not s.co) or (individual and not s.pe):
            raise APIError("service_not_for_audience", _("This service is not offered to your account type."), 409)
    versions = {s.id: cat.version_on(s) for s in services}
    if any(v.fee_minor is None for v in versions.values()) and not demo_fees:
        raise APIError("quote_required", _("This service has no fixed fee yet. Please request a quote."), 409, {"services": [s.slug for s in services if versions[s.id].fee_minor is None]})

    subj_rows = subjects or []
    qty = quantity or max(1, len(subj_rows))
    quote = cat.quote_bundle(bundle, qty) if bundle else cat.quote_service(service, qty, version=versions[service.id])
    first_service = services[0]
    days_max = bundle.days_max if bundle else versions[service.id].days_max
    approval_pending = False
    threshold = company.approval_threshold_minor if company else 0
    total = quote.total_minor
    if company and company.approval_required and total > threshold and role not in ("manager", "owner", "admin"):
        approval_pending = True

    req = Request.objects.create(
        ref=next_reference(), service=service, bundle=bundle, service_version=versions[service.id] if service else None, company=company, individual=individual,
        created_by=created_by, priority=priority, officer=_pick_officer(company, individual), eta_date=_eta(days_max),
        sla_due_date=today() + dt.timedelta(days=days_max if days_max is not None else settings.DEFAULT_SLA_DAYS), quantity=qty, note_for_client=note[:500],
        fee_minor=quote.fee_minor, gov_fee_minor=quote.gov_fee_minor, discount_minor=quote.discount_minor, renewal_of=renewal_of,
        status="on-hold" if approval_pending else "in-progress", approval_status="pending" if approval_pending else "none",
        on_hold_reason=_("Waiting for approval") if approval_pending else "")
    for s in subj_rows:
        RequestSubject.objects.create(request=req, employee=s.get("employee"), family_member=s.get("family_member"), label=s.get("label", ""))
    if bundle:
        for i, it in enumerate(bundle.items.select_related("service")):
            v = versions[it.service_id]
            item = RequestItem.objects.create(request=req, service=it.service, service_version=v, sort=i, fee_minor=v.fee_minor or 0, gov_fee_minor=v.gov_fee_estimate_minor or 0)
            docs.generate_for_request(req, v, item=item)
    else:
        docs.generate_for_request(req, versions[service.id])
    _history(req, "created", created_by, to_stage=1, to_status=req.status, note=note[:300])
    if approval_pending:
        Approval.objects.create(request=req, amount_minor=total, threshold_minor=threshold, requested_by=created_by)
        _history(req, "approval", created_by, note="approval requested")
        _notify_approvers(req, total)
    refresh_docs_status(req)
    if delivery:
        Delivery.objects.create(request=req, method=delivery.get("method", "courier"), address=delivery.get("address", ""), delivery_code=f"{secrets.randbelow(10**6):06d}")
    _make_invoice(req, quote, created_by)
    audit("request.created", actor=created_by, obj=req, request=request, company=company, ref=req.ref, total_minor=total)
    _notify_staff_new(req)
    return req


def _make_invoice(req: Request, quote: cat.Quote, by) -> None:
    owner = {"company": req.company} if req.company_id else {"individual": req.individual}
    lines = []
    for ln in quote.lines:
        service = Service.objects.get(slug=ln["service"])
        name = ln["name"]
        qty = ln["quantity"]
        if ln["unit_fee_minor"]:
            lines.append({"kind": "service_fee", "description_en": f"{name['en']} (our fee)", "description_ar": f"{name['ar']} (أتعابنا)", "quantity": qty, "unit_minor": ln["unit_fee_minor"]})
        if ln["gov_fee_minor"]:
            lines.append({"kind": "gov_fee", "description_en": f"{name['en']} (government fee, at cost)", "description_ar": f"{name['ar']} (الرسم الحكومي بالتكلفة)", "quantity": 1,
                          "unit_minor": ln["gov_fee_minor"], "authority": service.authority})
    if quote.discount_minor:
        lines.append({"kind": "discount", "description_en": "Discount", "description_ar": "خصم", "quantity": 1, "unit_minor": -quote.discount_minor})
    if lines:
        billing.create_invoice(owner, lines, request=req, created_by=by)


def _notify_approvers(req: Request, total: int) -> None:
    from notifications.services import notify_owner

    notify_owner(company=req.company, roles=("owner", "manager"), kind="request", tone="warn", title_en=f"Approval needed for {req.ref}", title_ar=f"مطلوب اعتماد للطلب {req.ref}",
                 body_en=f"Estimated total QAR {total / 100:,.2f} is above the approval limit.", body_ar=f"الإجمالي المقدّر {total / 100:,.2f} ريال قطري يتجاوز حد الاعتماد.",
                 link=f"/requests/{req.ref}", dedupe_key=f"approval-{req.pk}")


def _notify_staff_new(req: Request) -> None:
    if req.officer_id:
        from notifications.services import notify

        notify(req.officer, "request", tone="info", title_en=f"New request {req.ref}", title_ar=f"طلب جديد {req.ref}", body_en=owner_name(req), body_ar=owner_name(req),
               link=f"/staff/requests/{req.ref}", dedupe_key=f"new-{req.pk}", channels=("in_app",))


# ------------------------------------------------------------------------------ status derived from documents
def refresh_docs_status(req: Request) -> None:
    if req.status in ("done", "on-hold") and req.approval_status != "approved":
        return
    if req.status == "on-hold" and req.approval_status == "pending":
        return
    owes = docs.awaiting_client(req)
    if owes and req.status in ("in-progress", "needs-docs") and req.stage <= 2:
        new = "needs-docs"
    elif owes and req.status in ("in-progress", "needs-docs"):
        new = "needs-docs"
    elif not owes and req.status == "needs-docs":
        new = STAGE_STATUS[req.stage]
    else:
        return
    if new != req.status:
        old = req.status
        req.status = new
        req.save(update_fields=["status", "updated_at"])
        _history(req, "status", None, from_status=old, to_status=new, note="documents")


# ------------------------------------------------------------------------------ transitions
def _check_rules(req: Request, to_stage: int, item: RequestItem | None) -> None:
    service = item.service if item else req.service or (req.bundle.items.first().service if req.bundle_id else None)
    rules = rules_for(service)
    if req.approval_status == "pending":
        raise conflict("approval_pending", _("This request is waiting for approval and cannot start yet."))
    if to_stage >= rules["docs_required_before_stage"]:
        qs = req.document_requests.filter(required=True)
        if item is not None:
            qs = qs.filter(Q(item=item) | Q(item__isnull=True))
        if qs.exclude(status__in=["approved", "waived"]).exists():
            raise conflict("documents_not_approved", _("All required documents must be approved first."))
    credit = bool(req.company_id and req.company.plan in CREDIT_PLANS)
    pay_stage = rules["payment_required_before_stage_credit"] if credit else rules["payment_required_before_stage"]
    invoices = req.invoices.exclude(status__in=["void"])
    if to_stage >= pay_stage and invoices.exclude(status__in=["paid", "refunded"]).exists():
        raise conflict("payment_required", _("The invoice must be paid first."))
    if to_stage >= rules["receipts_required_before_stage"]:
        from billing.models import InvoiceLine

        missing = InvoiceLine.objects.filter(invoice__request=req, invoice__status="paid", kind="gov_fee", amount_minor__gt=0, receipt__isnull=True)
        if missing.exists():
            raise conflict("receipt_required", _("Upload the government fee receipts before closing."))


def _derive_status(req: Request, stage: int) -> str:
    if stage < 5 and docs.awaiting_client(req) and stage <= 2:
        return "needs-docs"
    return STAGE_STATUS[stage]


@transaction.atomic
def transition(req: Request, *, by, to_stage: int | None = None, to_status: str | None = None, note: str = "", item: RequestItem | None = None,
               client_note: str = "", request=None) -> Request:
    """Move a request (or one bundle item) through the six stages with the flow's rules. Staff only."""
    req = Request.objects.select_for_update().get(pk=req.pk)
    if req.status == "done":
        raise conflict("request_closed", _("This request is closed."))
    if to_status and to_status not in ("needs-docs", "in-progress", "waiting", "ready", "done", "on-hold"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"status": [_("Unknown status.")]})
    target = item or req
    old_stage, old_status = target.stage, target.status
    if to_stage is not None:
        if not 1 <= to_stage <= 6:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"stage": [_("Stage must be between 1 and 6.")]})
        if to_stage > old_stage:
            _check_rules(req, to_stage, item)
        target.stage = to_stage
    if to_status:
        if to_status == "done" and target.stage < 6:
            raise conflict("not_final_stage", _("Only requests in the last stage can be completed."))
        target.status = to_status
    elif to_stage is not None:
        target.status = _derive_status(req, target.stage) if item is None else STAGE_STATUS[target.stage]
    if target.stage == 6 and target.status != "on-hold":
        target.status = "done"
    target.save()
    if item is not None:  # roll the bundle up from its items
        stages = list(req.items.values_list("stage", flat=True))
        req.stage = min(stages)
        req.status = "done" if all(s == 6 for s in stages) else (STAGE_STATUS[req.stage] if req.status != "on-hold" else "on-hold")
    if req.stage != old_stage or item is not None:
        req.stage_entered_at = timezone.now()
    if req.status == "done":
        req.closed_at = timezone.now()
        req.on_hold_reason = ""
    if to_status == "on-hold":
        req.on_hold_reason = note[:300] or req.on_hold_reason
    if client_note:
        req.note_for_client = client_note[:500]
    req.save()
    _history(req, "stage" if target.stage != old_stage else "status", by, item=item, from_stage=old_stage, to_stage=target.stage, from_status=old_status, to_status=target.status, note=note[:500])
    audit("request.transition", actor=by, obj=req, request=request, company=req.company, ref=req.ref, to_stage=target.stage, to_status=target.status)
    _announce_transition(req, target, old_stage, old_status, client_note)
    if req.status == "done":
        _on_closed(req)
    return req


def _announce_transition(req: Request, target, old_stage: int, old_status: str, client_note: str) -> None:
    if target.stage == old_stage and target.status == old_status:
        return
    label = _stage_label(req, target.stage)
    done = req.status == "done"
    _notify_client(req, "ok" if (done or target.status == "ready") else ("bad" if target.status == "on-hold" else "info"),
                   f"{req.ref}: {label['en']}", f"{req.ref}: {label['ar']}", client_note, client_note,
                   key=f"stage-{req.pk}-{target.stage}-{target.status}-{timezone.now():%Y%m%d%H%M%S}")


def _on_closed(req: Request) -> None:
    from clients.services import refresh_compliance

    if req.company_id:
        refresh_compliance(req.company)
    _notify_client(req, "ok", f"{req.ref} is complete. Please rate our service.", f"اكتمل الطلب {req.ref}. يرجى تقييم خدمتنا.", key=f"rate-{req.pk}", channels=("in_app",))


@transaction.atomic
def bulk_transition(refs: list[str], by, to_stage: int | None, to_status: str | None, note: str = "") -> dict:
    ok, failed = [], []
    for req in Request.objects.filter(ref__in=refs):
        try:
            transition(req, by=by, to_stage=to_stage, to_status=to_status, note=note)
            ok.append(req.ref)
        except APIError as exc:
            failed.append({"ref": req.ref, "code": exc.code, "message": exc.message})
    return {"updated": ok, "failed": failed}


# ------------------------------------------------------------------------------ staff operations
def assign(req: Request, officer, by, request=None) -> Request:
    old = req.officer
    req.officer = officer
    req.save(update_fields=["officer", "updated_at"])
    _history(req, "assigned", by, note=f"{old} -> {officer}")
    audit("request.assigned", actor=by, obj=req, request=request, company=req.company, ref=req.ref, officer=str(officer))
    return req


def bulk_assign(refs: list[str], officer, by) -> int:
    n = 0
    for req in Request.objects.filter(ref__in=refs).exclude(status="done"):
        assign(req, officer, by)
        n += 1
    return n


def escalate(req: Request, by, note: str, request=None) -> Request:
    from accounts.models import User
    from notifications.services import notify_staff

    req.escalated, req.priority = True, "urgent"
    req.save(update_fields=["escalated", "priority", "updated_at"])
    _history(req, "escalated", by, note=note[:300])
    notify_staff(User.objects.filter(kind="staff", staff_role__in=("senior_officer", "manager"), is_active=True), "request", tone="bad",
                 title_en=f"Escalated: {req.ref}", title_ar=f"تصعيد: {req.ref}", body_en=note, body_ar=note, link=f"/staff/requests/{req.ref}", dedupe_key=f"esc-{req.pk}-{timezone.now():%Y%m%d%H}", channels=("in_app",))
    audit("request.escalated", actor=by, obj=req, request=request, company=req.company, ref=req.ref)
    return req


def set_priority(req: Request, priority: str, by) -> Request:
    if priority not in ("normal", "high", "urgent"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"priority": [_("Unknown priority.")]})
    req.priority = priority
    req.save(update_fields=["priority", "updated_at"])
    _history(req, "priority", by, note=priority)
    return req


def stuck_requests(days: int | None = None):
    """Open requests that have not changed stage for N days and are not waiting on the client or on hold."""
    days = days or settings.STUCK_REQUEST_DAYS
    cutoff = timezone.now() - dt.timedelta(days=days)
    return Request.objects.filter(stage_entered_at__lt=cutoff, stage__lt=6).exclude(status__in=["done", "on-hold", "needs-docs", "ready"])


@transaction.atomic
def reopen_under_version(req: Request, version, by, request=None) -> Request:
    """Staff opt-in: move an open request to a newer requirement version and ask for the documents that were added."""
    if req.status == "done":
        raise conflict("request_closed", _("This request is closed."))
    if req.service_id is None or version.service_id != req.service_id:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"version": [_("This version belongs to another service.")]})
    old = req.service_version
    req.service_version = version
    req.save(update_fields=["service_version", "updated_at"])
    docs.generate_for_request(req, version, source="update", update=version.source_update, due_date=version.source_update.client_deadline if version.source_update_id else None)
    _history(req, "version", by, note=f"v{old.number if old else '?'} -> v{version.number}")
    refresh_docs_status(req)
    audit("request.reopened_under_version", actor=by, obj=req, request=request, company=req.company, version=version.number)
    return req


# ------------------------------------------------------------------------------ approvals
@transaction.atomic
def decide_approval(req: Request, user, approve: bool, note: str = "", request=None) -> Request:
    approval = Approval.objects.select_for_update().filter(request=req).first()
    if approval is None or approval.status != "pending":
        raise conflict("no_pending_approval", _("There is no pending approval for this request."))
    if approval.requested_by_id == user.id:
        raise APIError("self_approval", _("You cannot approve your own request."), 403)
    approval.status, approval.decided_by, approval.decided_at, approval.note = ("approved" if approve else "rejected"), user, timezone.now(), note[:300]
    approval.save()
    req.approval_status = approval.status
    if approve:
        req.status, req.on_hold_reason = "in-progress", ""
    else:
        req.status, req.on_hold_reason = "on-hold", _("Approval rejected")
    req.save()
    _history(req, "approval", user, note=f"{approval.status}: {note[:200]}")
    audit(f"request.approval_{approval.status}", actor=user, obj=req, request=request, company=req.company, ref=req.ref)
    if approve:
        refresh_docs_status(req)
    _notify_client(req, "ok" if approve else "bad", f"{req.ref}: approval {approval.status}", f"{req.ref}: {'تم الاعتماد' if approve else 'تم رفض الاعتماد'}", key=f"appr-{req.pk}-{approval.status}")
    return req


# ------------------------------------------------------------------------------ messages
@transaction.atomic
def post_message(req: Request, user, body: str, *, internal: bool = False, attachments: list | None = None, side: str | None = None) -> Message:
    from documents.uploads import store_upload

    side = side or ("staff" if user.kind == "staff" else "client")
    if internal and side != "staff":
        raise APIError("permission_denied", _("You do not have permission to do this."), 403)
    if not body.strip() and not attachments:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"body": [_("Write a message or attach a file.")]})
    msg = Message.objects.create(request=req, author=user, author_side=side, internal=internal, body=body.strip())
    for up in attachments or []:
        stored = store_upload(up, uploader=user, purpose="message", company=req.company, individual=req.individual)
        MessageAttachment.objects.create(message=msg, file=stored)
    if not internal:
        from notifications.services import notify

        if side == "client" and req.officer_id:
            notify(req.officer, "message", tone="info", title_en=f"Message on {req.ref}", title_ar=f"رسالة على الطلب {req.ref}", body_en=body[:200], body_ar=body[:200],
                   link=f"/staff/requests/{req.ref}", dedupe_key=f"msg-{msg.pk}", channels=("in_app",))
        elif side == "staff":
            _notify_client(req, "info", f"New message on {req.ref}", f"رسالة جديدة على الطلب {req.ref}", body[:200], body[:200], key=f"msg-{msg.pk}")
    return msg


# ------------------------------------------------------------------------------ rating + delivery
def rate(req: Request, user, stars: int, comment: str = "") -> Request:
    if req.status != "done":
        raise conflict("not_completed", _("You can rate a request after it is completed."))
    if req.rating is not None:
        raise conflict("already_rated", _("This request was already rated."))
    if not 1 <= stars <= 5:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"rating": [_("Use a rating from 1 to 5.")]})
    req.rating, req.rating_comment, req.rated_at = stars, comment[:500], timezone.now()
    req.save(update_fields=["rating", "rating_comment", "rated_at", "updated_at"])
    audit("request.rated", actor=user, obj=req, company=req.company, stars=stars)
    return req


DELIVERY_STEPS = [("packed", "Packed at our office", "جُهّزت في مكتبنا"), ("out", "Out for delivery", "في الطريق إليك"), ("delivered", "Delivered", "تم التسليم")]


@transaction.atomic
def update_delivery(req: Request, by, *, status: str | None = None, courier_name: str = "", courier_phone: str = "", address: str = "", scheduled_for=None,
                    method: str | None = None) -> Delivery:
    d, created = Delivery.objects.get_or_create(request=req, defaults={"delivery_code": f"{secrets.randbelow(10**6):06d}"})
    if method:
        d.method = method
    if courier_name:
        d.courier_name = courier_name
    if courier_phone:
        d.courier_phone = courier_phone
    if address:
        d.address = address
    if scheduled_for:
        d.scheduled_for = scheduled_for
    if status:
        if status not in ("pending", "packed", "out", "delivered"):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"status": [_("Unknown delivery status.")]})
        d.status = status
        label = next((s for s in DELIVERY_STEPS if s[0] == status), None)
        if label:
            d.steps = [*d.steps, {"key": status, "en": label[1], "ar": label[2], "at": timezone.now().isoformat()}]
        if status == "delivered":
            d.delivered_at = timezone.now()
    d.save()
    _history(req, "delivery", by, note=d.status)
    if status:
        _notify_client(req, "info", f"{req.ref}: delivery {status}", f"{req.ref}: حالة التسليم {status}", key=f"del-{req.pk}-{status}")
    return d
