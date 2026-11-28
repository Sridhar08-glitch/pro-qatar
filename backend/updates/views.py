from __future__ import annotations

import json

from django.db.models import Q
from django.utils.translation import gettext as _
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from catalogue.models import Authority, DocumentType, Service
from core.errors import APIError, conflict, not_found
from core.permissions import HasPermission
from core.tenancy import get_context
from core.views import paginate, parse_date, require
from documents.models import DocumentRequest
from documents.signed import signed_url
from documents.uploads import store_upload

from . import services
from .models import GovernmentUpdate, UpdateDismissal, UpdateDocumentChange, UpdateNotice, UpdateRead, UpdateServiceChange


def update_dict(u: GovernmentUpdate, detail: bool = False, staff: bool = False) -> dict:
    data = {"id": u.id, "title": {"en": u.title_en, "ar": u.title_ar or u.title_en}, "body": {"en": u.body_en, "ar": u.body_ar or u.body_en},
            "authority": {"code": u.authority.code, "name": {"en": u.authority.name_en, "ar": u.authority.name_ar}}, "reference_no": u.reference_no or None, "source_url": u.source_url or None,
            "type": u.update_type, "severity": u.severity, "status": u.status, "published_at": u.published_at, "effective_date": u.effective_date, "client_deadline": u.client_deadline,
            "is_public": u.is_public, "attachment_url": signed_url(u.attachment)["url"] if u.attachment_id else None, "services": [c.service.slug for c in u.changes.select_related("service")]}
    if detail or staff:
        data["changes"] = [{"service": c.service.slug, "fee_minor": c.fee_minor, "gov_fee_estimate_minor": c.gov_fee_estimate_minor, "days_min": c.days_min, "days_max": c.days_max,
                            "extra_step": {"en": c.extra_step_en, "ar": c.extra_step_ar}, "blocks_progress": c.blocks_progress, "suspended": c.suspended,
                            "version": c.version.number if c.version_id else None,
                            "documents": [{**_doc_change(d)} for d in c.documents.select_related("document_type")]} for c in u.changes.select_related("service", "version").prefetch_related("documents__document_type")]
    if staff:
        data.update(confidence=u.confidence, sources=u.sources, needs_verification=u.needs_verification, origin=u.origin, audience=u.audience, renewal_window_days=u.renewal_window_days, reopen_open_requests=u.reopen_open_requests, superseded_by=u.superseded_by_id,
                    withdrawn_reason=u.withdrawn_reason or None, fanout_completed_at=u.fanout_completed_at, created_at=u.created_at)
    return data


def _doc_change(d: UpdateDocumentChange) -> dict:
    t = d.document_type
    return {"document_type": t.code, "name": {"en": t.name_en, "ar": t.name_ar or t.name_en}, "action": d.action, "required": d.required,
            "instructions": {"en": d.instructions_en, "ar": d.instructions_ar or d.instructions_en}}


def public_changes(u: GovernmentUpdate) -> dict:
    """The "what changes" list for the public site: per service the documents added or removed, the extra step, the days and whether the service is suspended.
    Our own fees and internal version ids are NOT included."""
    rows = []
    for c in u.changes.select_related("service").prefetch_related("documents__document_type"):
        docs = [_doc_change(d) for d in c.documents.all()]
        rows.append({"service": c.service.slug, "name": {"en": c.service.name_en, "ar": c.service.name_ar or c.service.name_en},
                     "days": {"min": c.days_min, "max": c.days_max} if c.days_min is not None or c.days_max is not None else None,
                     "extra_step": {"en": c.extra_step_en, "ar": c.extra_step_ar or c.extra_step_en} if c.extra_step_en else None, "suspended": c.suspended, "documents": docs})
    flat = [d for r in rows for d in r["documents"]]
    return {"changes": rows,
            "documents_added": sorted({d["document_type"] for d in flat if d["action"] == "add"}),
            "documents_removed": sorted({d["document_type"] for d in flat if d["action"] == "remove"})}


# ------------------------------------------------------------------------------ public + client
class PublicUpdates(APIView):
    """Public announcements (only items flagged public). Search by authority and service."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request):
        qs = GovernmentUpdate.objects.filter(is_public=True, status="published").select_related("authority")
        qp = request.query_params
        if qp.get("authority"):
            qs = qs.filter(authority__code=qp["authority"].upper())
        if qp.get("service"):
            qs = qs.filter(changes__service__slug=qp["service"])
        if qp.get("q"):
            qs = qs.filter(Q(title_en__icontains=qp["q"]) | Q(title_ar__icontains=qp["q"]) | Q(body_en__icontains=qp["q"]))
        return paginate(request, list(qs.distinct().order_by("-published_at")), lambda u: {**update_dict(u), **public_changes(u)})


class PublicUpdateDetail(APIView):
    """One public announcement with its "what changes" list (documents added or removed per service)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request, pk):
        u = GovernmentUpdate.objects.filter(pk=pk, is_public=True, status="published").select_related("authority").first()
        if u is None:
            raise not_found()
        return Response({**update_dict(u), **public_changes(u)})


def _notices(request):
    ctx = get_context(request)
    qs = UpdateNotice.objects.select_related("update__authority")
    if ctx.company:
        return qs.filter(company=ctx.company)
    if ctx.individual:
        return qs.filter(individual=ctx.individual)
    return qs.none()


class UpdateFeed(APIView):
    """The client's "Government updates" feed (unread/read, filter by authority)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "updates.view"

    def get(self, request):
        qs = _notices(request).exclude(update__status="draft")
        qp = request.query_params
        if qp.get("authority"):
            qs = qs.filter(update__authority__code=qp["authority"].upper())
        reads = set(UpdateRead.objects.filter(user=request.user).values_list("notice_id", flat=True))
        gone = set(UpdateDismissal.objects.filter(user=request.user).values_list("notice_id", flat=True))
        if qp.get("dismissed") in ("1", "true"):
            qs = qs.filter(id__in=gone)  # only what this user hid
        elif qp.get("include_dismissed") not in ("1", "true"):
            qs = qs.exclude(id__in=gone)
        rows = [n for n in qs if qp.get("unread") not in ("1", "true") or n.id not in reads]
        return paginate(request, rows, lambda n: {**update_dict(n.update), "notice_id": n.id, "read": n.id in reads, "dismissed": n.id in gone, "reasons": n.reasons,
                                                 "open_documents": DocumentRequest.objects.filter(update=n.update, company=n.company, individual=n.individual, status__in=["requested", "rejected"]).count()})


class UpdateDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "updates.view"

    def get(self, request, pk):
        n = _notices(request).filter(update_id=pk).first()
        if n is None:
            raise not_found()
        return Response({**update_dict(n.update, True), "notice_id": n.id, "reasons": n.reasons})


class UpdateMarkRead(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "updates.view"

    def post(self, request, pk):
        n = _notices(request).filter(update_id=pk).first()
        if n is None:
            raise not_found()
        UpdateRead.objects.get_or_create(notice=n, user=request.user)
        return Response({"read": True})


class UpdateDismiss(APIView):
    """``POST /updates/{id}/dismiss/`` hides the notice from the acting user's feed; ``DELETE`` undoes it. Per user: other members of the company still see it."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "updates.view"

    def _notice(self, request, pk):
        n = _notices(request).filter(update_id=pk).first()
        if n is None:
            raise not_found()
        return n

    def post(self, request, pk):
        n = self._notice(request, pk)
        UpdateDismissal.objects.get_or_create(notice=n, user=request.user)
        return Response({"dismissed": True, "notice_id": n.id})

    def delete(self, request, pk):
        n = self._notice(request, pk)
        UpdateDismissal.objects.filter(notice=n, user=request.user).delete()
        return Response({"dismissed": False, "notice_id": n.id})


# ------------------------------------------------------------------------------ staff console
class StaffUpdates(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.updates.view", "*": "staff.updates.manage"}
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request):
        qs = GovernmentUpdate.objects.select_related("authority")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        return paginate(request, list(qs.order_by("-id")), lambda u: update_dict(u, staff=True))

    def post(self, request):
        d = request.data if not isinstance(request.data.get("payload"), str) else json.loads(request.data["payload"])
        require(d, "title", "authority")
        a = Authority.objects.filter(code=str(d["authority"]).upper()).first()
        if a is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"authority": [_("Unknown authority.")]})
        u = GovernmentUpdate(authority=a, created_by=request.user)
        _apply(u, d)
        if "attachment" in request.FILES:
            u.attachment = store_upload(request.FILES["attachment"], uploader=request.user, purpose="circular")
        u.save()
        _apply_changes(u, d.get("changes", []))
        audit("update.created", request=request, obj=u)
        return Response(update_dict(u, staff=True), status=201)


def _apply(u: GovernmentUpdate, d) -> None:
    t = d.get("title") or {}
    b = d.get("body") or {}
    if t:
        u.title_en, u.title_ar = t.get("en", u.title_en), t.get("ar", u.title_ar)
    if b:
        u.body_en, u.body_ar = b.get("en", u.body_en), b.get("ar", u.body_ar)
    for f in ("reference_no", "source_url", "update_type", "severity", "is_public", "renewal_window_days", "reopen_open_requests", "audience"):
        if f in d:
            setattr(u, f, d[f])
    if "effective_date" in d:
        u.effective_date = parse_date(d["effective_date"], "effective_date")
    if "client_deadline" in d:
        u.client_deadline = parse_date(d["client_deadline"], "client_deadline")


def _apply_changes(u: GovernmentUpdate, changes: list) -> None:
    u.changes.all().delete()
    for c in changes:
        service = Service.objects.filter(slug=c.get("service")).first()
        if service is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"changes": [_("Unknown service.")]})
        ch = UpdateServiceChange.objects.create(update=u, service=service, fee_minor=c.get("fee_minor"), gov_fee_estimate_minor=c.get("gov_fee_estimate_minor"), days_min=c.get("days_min"),
                                                days_max=c.get("days_max"), extra_step_en=(c.get("extra_step") or {}).get("en", ""), extra_step_ar=(c.get("extra_step") or {}).get("ar", ""),
                                                blocks_progress=c.get("blocks_progress", True), suspended=bool(c.get("suspended")))
        for doc in c.get("documents", []):
            t = DocumentType.objects.filter(code=doc.get("document_type")).first()
            if t is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"documents": [_("Unknown document type.")]})
            UpdateDocumentChange.objects.create(change=ch, document_type=t, action=doc.get("action", "add"), required=doc.get("required", True),
                                                instructions_en=(doc.get("instructions") or {}).get("en", ""), instructions_ar=(doc.get("instructions") or {}).get("ar", ""))


class StaffUpdateDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.updates.view", "*": "staff.updates.manage"}

    def _get(self, pk) -> GovernmentUpdate:
        u = GovernmentUpdate.objects.select_related("authority").filter(pk=pk).first()
        if u is None:
            raise not_found()
        return u

    def get(self, request, pk):
        return Response(update_dict(self._get(pk), staff=True))

    def patch(self, request, pk):
        u = self._get(pk)
        if u.status != "draft":
            raise conflict("update_not_editable", _("Only drafts can be edited. Withdraw or supersede a published update."))
        _apply(u, request.data)
        if "authority" in request.data:
            a = Authority.objects.filter(code=str(request.data["authority"]).upper()).first()
            if a:
                u.authority = a
        u.save()
        if "changes" in request.data:
            _apply_changes(u, request.data["changes"])
        audit("update.edited", request=request, obj=u)
        return Response(update_dict(u, staff=True))

    def delete(self, request, pk):
        u = self._get(pk)
        if u.status != "draft":
            raise conflict("update_not_editable", _("Only drafts can be deleted."))
        u.delete()
        return Response(status=204)


class StaffUpdateImpact(StaffUpdateDetail):
    def get(self, request, pk):
        u = self._get(pk)
        aud = [a for a in request.query_params.get("audience", "open_requests").split(",") if a]
        window = request.query_params.get("window_days")
        return Response(services.impact(u, aud, int(window) if window else None))


class StaffUpdateAction(StaffUpdateDetail):
    perm_map = {"get": "staff.updates.view", "*": "staff.updates.publish"}

    def post(self, request, pk, action):
        u = self._get(pk)
        d = request.data
        if action == "publish":
            window = d.get("window_days")
            stats = services.publish(u, request.user, d.get("audience"), int(window) if window else None, d.get("reopen_open_requests"), request)
            u.refresh_from_db()
            return Response({"update": update_dict(u, staff=True), "fan_out": stats})
        if action == "withdraw":
            return Response(update_dict(services.withdraw(u, request.user, d.get("reason", ""), request), staff=True))
        if action == "supersede":
            new = GovernmentUpdate.objects.filter(pk=d.get("superseded_by")).first()
            if new is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"superseded_by": [_("Unknown update.")]})
            return Response(update_dict(services.supersede(u, new, request.user, request), staff=True))
        if action == "remind":
            return Response({"reminded": services.remind(u, request.user, bool(d.get("only_overdue")))})
        raise not_found()


class StaffUpdateTracker(StaffUpdateDetail):
    def get(self, request, pk):
        return Response(services.tracker(self._get(pk)))
