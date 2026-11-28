from __future__ import annotations

import datetime as dt

from django.db.models import Count, Sum
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from catalogue.models import Service
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.utils import client_ip, last_digits, normalise_phone
from core.views import paginate, require

from .models import Commission, ContactInquiry, Partner, PartnerEvent, Referral


class PublicView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []


class TrackRequest(PublicView):
    """Track by reference + the last digits of the phone or the e-mail on the account. Reveals nothing personal."""

    throttle_scope = "track"

    def post(self, request):
        from requests_app.models import Request

        ref = str(request.data.get("reference", "")).strip().upper()
        contact = str(request.data.get("contact", "")).strip()
        miss = APIError("not_found", _("We could not find a request with these details."), 404)
        if not ref or not contact:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"reference": [_("This field is required.")] if not ref else [], "contact": [_("This field is required.")] if not contact else []})
        req = Request.objects.filter(ref=ref).select_related("service__flow", "bundle", "company", "individual", "created_by").first()
        if req is None:
            raise miss
        owner = req.company or req.individual
        phones = {getattr(owner, "contact_phone", ""), getattr(owner, "phone", ""), getattr(req.created_by, "phone", "") or ""}
        emails = {(getattr(owner, "contact_email", "") or getattr(owner, "email", "")).lower(), (getattr(req.created_by, "email", "") or "").lower()}
        digits = last_digits(contact)
        ok = (("@" in contact and contact.lower() in emails and contact.strip()) or ("@" not in contact and len(digits) >= 4 and any(p and last_digits(p) .endswith(digits[-4:]) for p in phones)))
        if not ok:
            raise miss
        flow = (req.service or req.bundle.items.first().service).flow
        stages = [{"n": s.number, "label": {"en": s.label_en, "ar": s.label_ar}} for s in flow.stages.all()]
        name = req.service or req.bundle
        return Response({"reference": req.ref, "service": {"en": name.name_en, "ar": name.name_ar}, "stage": req.stage, "stages": stages, "status": req.status,
                         "eta_date": req.eta_date, "opened_at": req.opened_at, "needs_action": req.status == "needs-docs"})


class ContactForm(PublicView):
    throttle_scope = "contact"

    def post(self, request):
        d = request.data
        fields = {}
        if not str(d.get("name", "")).strip():
            fields["name"] = [_("This field is required.")]
        if not str(d.get("message", "")).strip():
            fields["message"] = [_("This field is required.")]
        if not (d.get("email") or d.get("phone")):
            fields["email"] = [_("Provide an e-mail or a phone number.")]
        if fields:
            raise APIError("validation_error", _("Some fields are not valid."), 400, fields)
        inq = ContactInquiry.objects.create(name=d["name"][:160], email=(d.get("email") or "")[:254], phone=normalise_phone(d.get("phone")) or "", company_name=(d.get("company_name") or "")[:200],
                                            topic=(d.get("topic") or "general")[:20], message=d["message"][:5000], payload=d.get("payload") or {}, partner_code=(d.get("partner_code") or "")[:40],
                                            ip=client_ip(request))
        from accounts.models import User
        from notifications.services import notify_staff

        notify_staff(User.objects.filter(kind="staff", is_active=True, staff_role__in=("manager", "senior_officer", "admin")), "system", tone="info", title_en=f"New enquiry from {inq.name}",
                     title_ar=f"استفسار جديد من {inq.name}", body_en=inq.message[:200], body_ar=inq.message[:200], link="/staff/inquiries", dedupe_key=f"inq-{inq.pk}", channels=("in_app",))
        return Response({"id": inq.id, "received": True}, status=201)


class PartnerLanding(PublicView):
    throttle_scope = "public"

    def get(self, request, code):
        p = Partner.objects.filter(code__iexact=code).exclude(status="paused").first()
        if p is None:
            raise not_found()
        return Response({"code": p.code, "name": {"en": p.name, "ar": p.name_ar or p.name}, "type": p.partner_type})


# ------------------------------------------------------------------------------ staff
def partner_dict(p: Partner) -> dict:
    agg = p.commissions.aggregate(earned=Sum("amount_minor"))
    pending = p.commissions.filter(status="pending").aggregate(n=Sum("amount_minor"))["n"] or 0
    return {"id": p.id, "name": {"en": p.name, "ar": p.name_ar or p.name}, "type": p.partner_type, "code": p.code, "contact": {"name": p.contact_name, "email": p.contact_email, "phone": p.contact_phone},
            "commission_pct": str(p.commission_pct), "status": p.status, "clients": p.referrals.exclude(status="lost").count(), "earned_minor": agg["earned"] or 0, "pending_minor": pending,
            "referral_link": f"/p/{p.code}", "referral_url": referral_url(p), "invite_text": invite_text(p), **event_summary(p)}


def referral_url(p: Partner) -> str:
    from django.conf import settings

    return f"{settings.FRONTEND_BASE_URL.rstrip('/')}/p/{p.code}"


def invite_text(p: Partner) -> dict:
    link = referral_url(p)
    return {"en": f"Hello {p.contact_name or p.name}, we would like to invite {p.name} to the ProQatar partner programme. Your referral link: {link} (code {p.code}).",
            "ar": f"مرحباً {p.contact_name or p.name_ar or p.name}، نود دعوة {p.name_ar or p.name} إلى برنامج شركاء برو قطر. رابط الإحالة الخاص بكم: {link} (الرمز {p.code})."}


def event_summary(p: Partner) -> dict:
    ev = list(p.events.all())
    last = lambda kinds: next((e.created_at for e in ev if e.kind in kinds), None)  # noqa: E731 (events are newest first)
    return {"invites_sent": sum(1 for e in ev if e.kind == "invite_sent"), "reminders_sent": sum(1 for e in ev if e.kind == "invite_reminder"),
            "last_invited_at": last(("invite_sent",)), "last_reminded_at": last(("invite_reminder",)),
            "link_copies": sum(1 for e in ev if e.kind == "link_copied"), "last_link_copied_at": last(("link_copied",)), "text_copies": sum(1 for e in ev if e.kind == "text_copied")}


class StaffPartners(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.partners.manage", "*": "staff.partners.manage"}

    def get(self, request):
        return paginate(request, list(Partner.objects.all().order_by("name")), partner_dict)

    def post(self, request):
        d = request.data
        require(d, "name", "code")
        if Partner.objects.filter(code__iexact=d["code"]).exists():
            raise APIError("duplicate", _("This identifier already exists."), 409)
        p = Partner.objects.create(name=d["name"], name_ar=d.get("name_ar", ""), partner_type=d.get("type", "other"), code=d["code"].lower(), contact_name=d.get("contact_name", ""),
                                   contact_email=d.get("contact_email", ""), contact_phone=d.get("contact_phone", ""), commission_pct=d.get("commission_pct", 10), status=d.get("status", "invited"))
        audit("partner.created", request=request, obj=p)
        return Response(partner_dict(p), status=201)


class StaffPartnerDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.partners.manage"

    def patch(self, request, pk):
        p = Partner.objects.filter(pk=pk).first()
        if p is None:
            raise not_found()
        for f in ("name", "name_ar", "contact_name", "contact_email", "contact_phone", "commission_pct", "status"):
            if f in request.data:
                setattr(p, f, request.data[f])
        p.save()
        audit("partner.updated", request=request, obj=p)
        return Response(partner_dict(p))

    def get(self, request, pk):
        p = Partner.objects.filter(pk=pk).first()
        if p is None:
            raise not_found()
        data = partner_dict(p)
        data["referrals"] = [{"id": r.id, "lead": r.lead_name, "status": r.status, "converted_at": r.converted_at} for r in p.referrals.all()]
        data["commissions"] = [{"id": c.id, "invoice": c.invoice.number if c.invoice_id else None, "amount_minor": c.amount_minor, "status": c.status} for c in p.commissions.select_related("invoice")]
        return Response(data)


class StaffPartnerRemind(APIView):
    """``POST /staff/partners/{id}/remind/`` ``{channel?: "email" (default) | "whatsapp"}`` sends the invitation (first time) or a reminder (when already invited) to the partner's contact.
    ``delivery`` is ``sent``, ``logged`` (no provider configured: nothing leaves the server) or ``failed``. ``409 no_contact`` without an e-mail / phone."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.partners.manage"

    def post(self, request, pk):
        from notifications.providers import ADAPTERS

        p = Partner.objects.filter(pk=pk).first()
        if p is None:
            raise not_found()
        channel = request.data.get("channel", "email")
        if channel not in ("email", "whatsapp"):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"channel": [_("Use email or whatsapp.")]})
        to = p.contact_email if channel == "email" else p.contact_phone
        if not to:
            raise APIError("no_contact", _("This partner has no contact details for that channel."), 409)
        if p.status == "paused":
            raise APIError("partner_paused", _("This partner is paused."), 409)
        recent = p.events.filter(kind__in=("invite_sent", "invite_reminder"), created_at__gte=timezone.now() - dt.timedelta(hours=1)).exists()
        if recent:
            raise APIError("too_soon", _("An invitation was already sent in the last hour."), 429)
        kind = "invite_reminder" if p.events.filter(kind="invite_sent").exists() else "invite_sent"
        text = invite_text(p)
        subject = "ProQatar partner programme" if kind == "invite_sent" else "Reminder: ProQatar partner programme"
        body = text["en"] + "\n\n" + text["ar"]
        msg = ADAPTERS[channel].send(to, subject, body, template_key="generic")
        PartnerEvent.objects.create(partner=p, kind=kind, channel=channel, delivery=msg.status, by=request.user)
        audit("partner.invite_sent" if kind == "invite_sent" else "partner.invite_reminded", request=request, obj=p, channel=channel, delivery=msg.status)
        data = partner_dict(p)
        return Response({"kind": kind, "channel": channel, "delivery": msg.status, "partner": data}, status=201)


class StaffPartnerCopied(APIView):
    """``POST /staff/partners/{id}/copied/`` ``{what?: "link" (default) | "text"}`` records that staff copied the referral link or the invitation text. Returns the counts."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.partners.manage"

    def post(self, request, pk):
        p = Partner.objects.filter(pk=pk).first()
        if p is None:
            raise not_found()
        what = request.data.get("what", "link")
        if what not in ("link", "text"):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"what": [_("Use link or text.")]})
        PartnerEvent.objects.create(partner=p, kind="link_copied" if what == "link" else "text_copied", by=request.user)
        return Response({"recorded": what, "referral_url": referral_url(p), "invite_text": invite_text(p), **event_summary(p)}, status=201)


class StaffCommissionPay(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.partners.manage"

    def post(self, request, pk):
        c = Commission.objects.filter(pk=pk).first()
        if c is None:
            raise not_found()
        if c.status == "paid":
            return Response({"status": "paid"})
        c.status, c.paid_at, c.paid_by = "paid", timezone.now(), request.user
        c.save()
        audit("partner.commission_paid", request=request, obj=c, amount_minor=c.amount_minor)
        return Response({"status": "paid"})


class StaffInquiries(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.companies.view", "*": "staff.companies.edit"}

    def get(self, request):
        qs = ContactInquiry.objects.all().order_by("-created_at")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        return paginate(request, list(qs), lambda i: {"id": i.id, "name": i.name, "email": i.email, "phone": i.phone, "company_name": i.company_name, "topic": i.topic,
                                                      "message": i.message, "status": i.status, "created_at": i.created_at, "partner_code": i.partner_code})

    def patch(self, request, pk):
        i = ContactInquiry.objects.filter(pk=pk).first()
        if i is None:
            raise not_found()
        if request.data.get("status") in ("new", "contacted", "closed"):
            i.status = request.data["status"]
            i.save(update_fields=["status"])
        return Response({"id": i.id, "status": i.status})
