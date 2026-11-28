from __future__ import annotations

import datetime as dt

from django.db.models import Q
from django.utils.translation import gettext as _
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from catalogue import services as cat
from catalogue.models import Bundle, DocumentType, Service, ServiceVersion
from catalogue.serializers import bi
from clients.models import Employee, FamilyMember
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.tenancy import get_context, owner_kwargs, scope_queryset
from core.utils import today
from core.views import paginate, parse_date, require
from documents import services as docs
from documents.models import DocumentRequest
from documents.views import request_slot_dict

from . import services as rs
from .models import CannedReply, Delivery, Message, Request, SavedView


def _flow(req: Request):
    return (req.service or req.bundle.items.first().service).flow


def request_dict(req: Request, detail: bool = False, staff: bool = False) -> dict:
    flow = _flow(req)
    stages = [{"n": s.number, "label": {"en": s.label_en, "ar": s.label_ar}} for s in flow.stages.all()]
    items = list(req.items.select_related("service"))
    rollup = (sum(i.stage for i in items) / (6 * len(items))) if items else req.stage / 6
    data = {
        "ref": req.ref, "service": ({"id": req.service.slug, "name": bi(req.service, "name"), "authority": req.service.authority.code, "category": req.service.category.slug} if req.service_id else None),
        "bundle": ({"id": req.bundle.slug, "name": bi(req.bundle, "name")} if req.bundle_id else None),
        "owner": {"type": "company" if req.company_id else "individual", "id": (req.company or req.individual).id, "name": (req.company or req.individual).name},
        "stage": req.stage, "stages": stages, "status": req.status, "priority": req.priority, "progress": round(rollup * 100),
        "officer": {"id": req.officer_id, "name": req.officer.full_name, "name_ar": req.officer.full_name_ar} if req.officer_id else None,
        "opened_at": req.opened_at, "eta_date": req.eta_date, "sla_due_date": req.sla_due_date, "sla_breached": req.sla_breached, "closed_at": req.closed_at,
        "quantity": req.quantity, "note": req.note_for_client, "on_hold_reason": req.on_hold_reason,
        "fees": {"fee_minor": req.fee_minor, "gov_fee_minor": req.gov_fee_minor, "discount_minor": req.discount_minor, "total_minor": req.total_minor, "currency": "QAR",
                 "gov_fee_at_cost": True},
        "approval": {"status": req.approval_status}, "rating": {"stars": req.rating, "comment": req.rating_comment} if req.rating else None,
        "version": req.service_version.number if req.service_version_id else None,
        "items": [{"id": i.id, "service": i.service.slug, "name": bi(i.service, "name"), "stage": i.stage, "status": i.status, "fee_minor": i.fee_minor, "gov_fee_minor": i.gov_fee_minor} for i in items],
        "subjects": [{"employee_id": s.employee_id, "family_member_id": s.family_member_id, "name": (s.employee.name if s.employee_id else s.family_member.name if s.family_member_id else s.label)}
                     for s in req.subjects.select_related("employee", "family_member")],
        "open_documents": req.document_requests.filter(status__in=["requested", "rejected"]).count(),
    }
    if staff:
        data.update(escalated=req.escalated, time_spent_minutes=req.time_spent_minutes, stuck=req.stage_entered_at < rs.timezone.now() - dt.timedelta(days=3) and req.status not in ("done", "on-hold", "ready", "needs-docs"))
    if detail:
        data["history"] = [{"kind": h.kind, "from_stage": h.from_stage, "to_stage": h.to_stage, "from_status": h.from_status, "to_status": h.to_status, "note": h.note if staff or h.kind != "assigned" else "",
                            "at": h.created_at, "by": h.by.full_name if h.by_id and (staff or h.by.kind == "client") else (_("ProQatar") if h.by_id else None)} for h in req.history.select_related("by")]
        data["documents"] = [request_slot_dict(d) for d in req.document_requests.select_related("document_type", "subject_employee", "subject_family", "document", "rejection_reason", "template_file")]
        data["invoices"] = [{"number": i.number, "status": i.status, "total_minor": i.total_minor, "issued_on": i.issued_on} for i in req.invoices.all()]
        if hasattr(req, "delivery"):
            d = req.delivery
            data["delivery"] = {"method": d.method, "status": d.status, "address": d.address, "courier_name": d.courier_name, "courier_phone": d.courier_phone,
                                "scheduled_for": d.scheduled_for, "steps": d.steps, "delivery_code": d.delivery_code if not staff else None}
        if hasattr(req, "approval"):
            a = req.approval
            data["approval"] = {"status": a.status, "amount_minor": a.amount_minor, "threshold_minor": a.threshold_minor, "decided_at": a.decided_at, "note": a.note}
    return data


def message_dict(m: Message) -> dict:
    from documents.signed import signed_url

    return {"id": m.id, "side": m.author_side, "internal": m.internal, "body": m.body, "at": m.created_at, "author": m.author.full_name if m.author_id else None,
            "attachments": [{"name": a.file.original_name, "size": a.file.size, "content_type": a.file.content_type, "url": signed_url(a.file)["url"]} for a in m.attachments.select_related("file")]}


def _qs(request):
    ctx = get_context(request)
    qs = Request.objects.select_related("service__authority", "service__category", "service__flow", "bundle", "company", "individual", "officer", "service_version")
    return scope_queryset(qs, ctx, "company", "individual", "subjects__employee")


def _get(request, ref) -> Request:
    r = _qs(request).filter(ref=ref).first()
    if r is None:
        raise not_found()
    return r


class RequestList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "requests.view", "post": ("requests.create", "staff.requests.create")}
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request):
        qs = _qs(request).distinct()
        qp = request.query_params
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        if qp.get("open") in ("1", "true"):
            qs = qs.exclude(status="done")
        if qp.get("stage"):
            qs = qs.filter(stage=int(qp["stage"]))
        if qp.get("service"):
            qs = qs.filter(Q(service__slug=qp["service"]) | Q(items__service__slug=qp["service"]))
        if qp.get("employee"):
            qs = qs.filter(subjects__employee_id=qp["employee"])
        if qp.get("q"):
            qs = qs.filter(Q(ref__icontains=qp["q"]) | Q(service__name_en__icontains=qp["q"]) | Q(service__name_ar__icontains=qp["q"]))
        if qp.get("needs_action") in ("1", "true"):
            qs = qs.filter(status__in=["needs-docs", "on-hold"])
        order = qp.get("ordering", "-opened_at")
        qs = qs.order_by(order if order.lstrip("-") in ("opened_at", "eta_date", "stage", "status", "ref") else "-opened_at")
        return paginate(request, list(qs), request_dict)

    def post(self, request):
        ctx = get_context(request)
        d = request.data
        target_company, target_individual = ctx.company, ctx.individual
        if ctx.is_staff:
            # Staff open a request on behalf of a client: exactly one of company / individual is required.
            from clients.models import Company, Individual

            if not ctx.has("staff.requests.create"):
                raise APIError("permission_denied", _("You do not have permission to do this."), 403)
            cid, iid = d.get("company"), d.get("individual")
            if bool(cid) == bool(iid):
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"company": [_("Choose a company or an individual.")]})
            if cid:
                target_company = Company.objects.filter(pk=cid, is_active=True).first() if str(cid).isdigit() else None
                if target_company is None:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {"company": [_("Unknown company.")]})
                target_individual = None
            else:
                target_individual = Individual.objects.filter(pk=iid).first() if str(iid).isdigit() else None
                if target_individual is None:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {"individual": [_("Unknown individual.")]})
                target_company = None
            owner = {"company": target_company} if target_company else {"individual": target_individual}
        else:
            if not (ctx.has("requests.create")):
                raise APIError("permission_denied", _("You do not have permission to do this."), 403)
            owner = owner_kwargs(ctx)
        service = Service.objects.filter(slug=d.get("service")).first() if d.get("service") else None
        bundle = Bundle.objects.filter(slug=d.get("bundle"), active=True).first() if d.get("bundle") else None
        if d.get("service") and service is None or d.get("bundle") and bundle is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"service": [_("Unknown service.")]})
        subjects = []
        for eid in d.get("employee_ids") or []:
            e = Employee.objects.filter(company=target_company, pk=eid, deleted_at__isnull=True).first() if target_company else None
            if e is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"employee_ids": [_("Unknown employee.")]})
            subjects.append({"employee": e})
        for fid in d.get("family_ids") or []:
            f = FamilyMember.objects.filter(individual=target_individual, pk=fid, deleted_at__isnull=True).first() if target_individual else None
            if f is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"family_ids": [_("Unknown family member.")]})
            subjects.append({"family_member": f})
        if d.get("new_hire_name"):
            subjects.append({"label": str(d["new_hire_name"])[:160]})
        req = rs.create_request(owner=owner, created_by=request.user, service=service, bundle=bundle, subjects=subjects, quantity=d.get("quantity"), note=d.get("note", ""),
                                delivery=d.get("delivery"), role=ctx.role, request=request)
        if ctx.is_staff:
            audit("request.created_on_behalf", request=request, obj=req, company=target_company, ref=req.ref, by_staff=str(request.user),
                  owner_type="company" if target_company else "individual")
        return Response(request_dict(req, True, staff=ctx.is_staff), status=201)


class RequestEstimate(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "requests.view"

    def post(self, request):
        return Response(cat.estimate(request.data.get("items") or [], int(request.data.get("employees") or 1)))


class RequestDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "requests.view"

    def get(self, request, ref):
        return Response(request_dict(_get(request, ref), True))


class RequestMessages(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "requests.view", "post": "messages.send"}
    parser_classes = [JSONParser, FormParser, MultiPartParser]
    throttle_scope = "upload"

    def get(self, request, ref):
        req = _get(request, ref)
        return Response([message_dict(m) for m in req.messages.filter(internal=False).select_related("author")])

    def post(self, request, ref):
        req = _get(request, ref)
        m = rs.post_message(req, request.user, request.data.get("body", ""), attachments=request.FILES.getlist("files"))
        return Response(message_dict(m), status=201)


class RequestApproval(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "requests.approve"

    def post(self, request, ref, decision):
        req = _get(request, ref)
        rs.decide_approval(req, request.user, decision == "approve", request.data.get("note", ""), request)
        return Response(request_dict(req, True))


class RequestRate(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "requests.rate"

    def post(self, request, ref):
        req = _get(request, ref)
        rs.rate(req, request.user, int(request.data.get("stars", 0) or 0), request.data.get("comment", ""))
        return Response(request_dict(req, True))


class RequestDocuments(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.view"

    def get(self, request, ref):
        req = _get(request, ref)
        return Response([request_slot_dict(d) for d in req.document_requests.select_related("document_type", "subject_employee", "subject_family", "document", "rejection_reason", "template_file")])


# ------------------------------------------------------------------------------ staff
class StaffQueue(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def get(self, request):
        qp = request.query_params
        qs = Request.objects.select_related("service__authority", "service__category", "service__flow", "bundle", "company", "individual", "officer", "service_version")
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        elif qp.get("include_done") not in ("1", "true"):
            qs = qs.exclude(status="done")
        for param, lookup in (("stage", "stage"), ("officer", "officer_id"), ("company", "company_id"), ("priority", "priority"), ("authority", "service__authority__code"),
                              ("category", "service__category__slug")):
            if qp.get(param):
                qs = qs.filter(**{lookup: qp[param]})
        if qp.get("mine") in ("1", "true"):
            qs = qs.filter(officer=request.user)
        if qp.get("unassigned") in ("1", "true"):
            qs = qs.filter(officer__isnull=True)
        if qp.get("q"):
            qs = qs.filter(Q(ref__icontains=qp["q"]) | Q(company__name__icontains=qp["q"]) | Q(individual__name__icontains=qp["q"]))
        rows = list(qs.order_by("sla_due_date", "-opened_at"))
        if qp.get("breached") in ("1", "true"):
            rows = [r for r in rows if r.sla_breached]
        if qp.get("stuck") in ("1", "true"):
            ids = set(rs.stuck_requests().values_list("id", flat=True))
            rows = [r for r in rows if r.id in ids]
        if qp.get("group") == "stage":
            board = {n: [request_dict(r, staff=True) for r in rows if r.stage == n] for n in range(1, 7)}
            return Response({"board": board, "counts": {n: len(v) for n, v in board.items()}})
        return paginate(request, rows, lambda r: request_dict(r, staff=True))


def _staff_get(ref) -> Request:
    r = Request.objects.filter(ref=ref).select_related("service__flow", "bundle", "company", "individual", "officer").first()
    if r is None:
        raise not_found()
    return r


class StaffRequestDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def get(self, request, ref):
        req = _staff_get(ref)
        data = request_dict(req, True, staff=True)
        data["messages"] = [message_dict(m) for m in req.messages.select_related("author")]
        data["checklist"] = data["documents"]
        data["canned_replies"] = [{"key": c.key, "title": {"en": c.title_en, "ar": c.title_ar}, "body": {"en": c.body_en, "ar": c.body_ar}} for c in CannedReply.objects.all()]
        return Response(data)


class StaffTransition(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def post(self, request, ref):
        req = _staff_get(ref)
        d = request.data
        item = req.items.filter(pk=d["item"]).first() if d.get("item") else None
        rs.transition(req, by=request.user, to_stage=d.get("stage"), to_status=d.get("status"), note=d.get("note", ""), item=item, client_note=d.get("client_note", ""), request=request)
        req.refresh_from_db()
        return Response(request_dict(req, True, staff=True))


class StaffAssign(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.assign"

    def post(self, request, ref):
        from accounts.models import User

        officer = User.objects.filter(pk=request.data.get("officer"), kind="staff", is_active=True).first()
        if officer is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"officer": [_("Unknown officer.")]})
        return Response(request_dict(rs.assign(_staff_get(ref), officer, request.user, request), staff=True))


class StaffEscalate(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.escalate"

    def post(self, request, ref):
        return Response(request_dict(rs.escalate(_staff_get(ref), request.user, request.data.get("note", ""), request), staff=True))


class StaffPriority(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def post(self, request, ref):
        return Response(request_dict(rs.set_priority(_staff_get(ref), request.data.get("priority", ""), request.user), staff=True))


class StaffNote(APIView):
    """Internal notes (never shown to clients) and client-visible replies from the officer."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.messages"
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def post(self, request, ref):
        req = _staff_get(ref)
        internal = str(request.data.get("internal", "")).lower() in ("1", "true")
        m = rs.post_message(req, request.user, request.data.get("body", ""), internal=internal, attachments=request.FILES.getlist("files"))
        if request.data.get("minutes"):
            req.time_spent_minutes += int(request.data["minutes"])
            req.save(update_fields=["time_spent_minutes"])
        return Response(message_dict(m), status=201)


class StaffBulk(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.bulk"

    def post(self, request, action):
        d = request.data
        refs = d.get("refs") or []
        if not refs:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"refs": [_("Choose at least one request.")]})
        if action == "status":
            return Response(rs.bulk_transition(refs, request.user, d.get("stage"), d.get("status"), d.get("note", "")))
        if action == "assign":
            from accounts.models import User

            officer = User.objects.filter(pk=d.get("officer"), kind="staff", is_active=True).first()
            if officer is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"officer": [_("Unknown officer.")]})
            return Response({"assigned": rs.bulk_assign(refs, officer, request.user)})
        raise not_found()


class StaffStuck(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def get(self, request):
        return paginate(request, list(rs.stuck_requests(int(request.query_params.get("days", 0) or 0) or None).select_related("service__authority", "service__category", "service__flow", "bundle", "company", "individual", "officer")),
                        lambda r: request_dict(r, staff=True))


class StaffDelivery(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def put(self, request, ref):
        req = _staff_get(ref)
        d = request.data
        delivery = rs.update_delivery(req, request.user, status=d.get("status"), courier_name=d.get("courier_name", ""), courier_phone=d.get("courier_phone", ""),
                                      address=d.get("address", ""), scheduled_for=parse_date(d.get("scheduled_for"), "scheduled_for"), method=d.get("method"))
        return Response({"status": delivery.status, "steps": delivery.steps, "delivery_code": delivery.delivery_code})


class StaffRequestDocument(APIView):
    """Staff asks for an additional document with a note (creates a DocumentRequest and notifies the client)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.documents.request"

    def post(self, request, ref):
        req = _staff_get(ref)
        d = request.data
        require(d, "document_type")
        t = DocumentType.objects.filter(code=d["document_type"]).first()
        if t is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"document_type": [_("Unknown document type.")]})
        emp = Employee.objects.filter(pk=d.get("employee_id"), company=req.company).first() if d.get("employee_id") else None
        fam = FamilyMember.objects.filter(pk=d.get("family_member_id"), individual=req.individual).first() if d.get("family_member_id") else None
        dr = docs.request_additional(req, t, d.get("note", ""), parse_date(d.get("due_date"), "due_date"), request.user, emp, fam, bool(d.get("required", True)), request)
        return Response(request_slot_dict(dr), status=201)


class StaffReopen(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.assign"

    def post(self, request, ref):
        req = _staff_get(ref)
        v = ServiceVersion.objects.filter(service=req.service, number=request.data.get("version")).first()
        if v is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"version": [_("Unknown version.")]})
        return Response(request_dict(rs.reopen_under_version(req, v, request.user, request), True, staff=True))


class CannedReplies(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.messages"

    def get(self, request):
        return Response([{"key": c.key, "title": {"en": c.title_en, "ar": c.title_ar}, "body": {"en": c.body_en, "ar": c.body_ar}} for c in CannedReply.objects.all()])

    def post(self, request):
        d = request.data
        c = CannedReply.objects.create(key=d["key"], title_en=d["title"]["en"], title_ar=d["title"]["ar"], body_en=d["body"]["en"], body_ar=d["body"]["ar"])
        audit("canned_reply.created", request=request, obj=c)
        return Response({"key": c.key}, status=201)


class SavedViews(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.requests.work"

    def get(self, request):
        qs = SavedView.objects.filter(Q(user=request.user) | Q(shared=True))
        if request.query_params.get("scope"):
            qs = qs.filter(scope=request.query_params["scope"])
        return Response([{"id": v.id, "scope": v.scope, "name": v.name, "filters": v.filters, "shared": v.shared} for v in qs])

    def post(self, request):
        d = request.data
        require(d, "name")
        v = SavedView.objects.create(user=request.user, scope=d.get("scope", "queue"), name=d["name"][:80], filters=d.get("filters", {}), shared=bool(d.get("shared")))
        return Response({"id": v.id}, status=201)

    def delete(self, request, pk=None):
        SavedView.objects.filter(pk=pk, user=request.user).delete()
        return Response(status=204)
