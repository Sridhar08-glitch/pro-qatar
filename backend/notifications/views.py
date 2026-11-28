from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.tenancy import get_context, owner_kwargs, scope_queryset
from core.views import paginate
from documents.models import Document

from . import expiry
from audit.services import log as audit
from .models import MessageTemplate, Notification, ReminderSetting
from .services import get_prefs


def notification_dict(n: Notification) -> dict:
    return {"id": n.id, "kind": n.kind, "tone": n.tone, "title": {"en": n.title_en, "ar": n.title_ar or n.title_en}, "body": {"en": n.body_en, "ar": n.body_ar or n.body_en},
            "link": n.link, "read": n.read_at is not None, "created_at": n.created_at, "data": n.data}


class NotificationList(APIView):
    def get(self, request):
        qs = Notification.objects.filter(user=request.user)
        ctx = get_context(request)
        if ctx.company:
            qs = qs.filter(models_q_company(ctx.company))
        if request.query_params.get("unread") in ("1", "true"):
            qs = qs.filter(read_at__isnull=True)
        if request.query_params.get("kind"):
            qs = qs.filter(kind=request.query_params["kind"])
        return paginate(request, list(qs), notification_dict)


def models_q_company(company):
    from django.db.models import Q

    return Q(company=company) | Q(company__isnull=True)


class UnreadCount(APIView):
    def get(self, request):
        return Response({"unread": Notification.objects.filter(user=request.user, read_at__isnull=True).count()})


class MarkRead(APIView):
    def post(self, request, pk=None):
        qs = Notification.objects.filter(user=request.user, read_at__isnull=True)
        if pk is not None:
            qs = qs.filter(pk=pk)
            if not Notification.objects.filter(user=request.user, pk=pk).exists():
                raise not_found()
        n = qs.update(read_at=timezone.now())
        return Response({"marked": n})


class Preferences(APIView):
    FIELDS = ("in_app", "email", "whatsapp", "sms", "lead_days", "digest")

    def _d(self, p) -> dict:
        return {f: getattr(p, f) for f in self.FIELDS} | {"available_lead_days": [90, 60, 30, 7]}

    def get(self, request):
        return Response(self._d(get_prefs(request.user)))

    def put(self, request):
        p = get_prefs(request.user)
        for f in self.FIELDS:
            if f in request.data:
                if f == "lead_days" and not set(request.data[f]) <= {90, 60, 30, 7}:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {"lead_days": [_("Use 90, 60, 30 or 7.")]})
                setattr(p, f, request.data[f])
        p.save()
        return Response(self._d(p))

    patch = put


class RenewNow(APIView):
    """One-click renewal: opens a pre-filled renewal request for an expiring document."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = ("requests.create", "staff.requests.create")

    def post(self, request, pk):
        """Clients renew their own documents. Staff (``staff.requests.create``) renew on behalf of the document's owner: the company or individual is taken from the document."""
        ctx = get_context(request)
        if ctx.is_staff:
            doc = Document.objects.filter(pk=pk, deleted_at__isnull=True).select_related("company", "individual", "document_type").first()
            if doc is None:
                raise not_found()
            owner = {"company": doc.company} if doc.company_id else {"individual": doc.individual}
        else:
            doc = scope_queryset(Document.objects.filter(deleted_at__isnull=True), ctx, "company", "individual", "employee").filter(pk=pk).first()
            if doc is None:
                raise not_found()
            owner = owner_kwargs(ctx)
        from requests_app.views import request_dict

        req = expiry.renew_document(doc, request.user, owner, ctx.role, request)
        if ctx.is_staff:
            audit("request.renewed_on_behalf", request=request, obj=req, company=doc.company, ref=req.ref, document=doc.pk)
        return Response(request_dict(req, True, staff=ctx.is_staff), status=201)


class StaffRadar(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.expiry.view"

    def get(self, request):
        within = int(request.query_params.get("within_days", 90))
        qs = expiry.radar_documents(within_days=within)
        if request.query_params.get("company"):
            qs = qs.filter(company_id=request.query_params["company"])
        if request.query_params.get("include_demo") not in ("1", "true"):
            from django.db.models import Q

            qs = qs.filter(Q(company__is_demo=False) | Q(individual__is_demo=False))
        items = [{**expiry.radar_item(d), "client": (d.company or d.individual).name, "client_type": "company" if d.company_id else "individual",
                  "client_id": (d.company or d.individual).id} for d in qs]
        groups: dict = {}
        for i in items:
            groups.setdefault(i["urgency"], []).append(i)
        return Response({"count": len(items), "groups": groups})


class StaffDigest(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.expiry.view"

    def get(self, request):
        return Response(expiry.staff_digest())


class StaffTemplates(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.messages", "*": "staff.settings.manage"}

    def get(self, request):
        return Response([{"key": t.key, "channel": t.channel, "subject": {"en": t.subject_en, "ar": t.subject_ar}, "body": {"en": t.body_en, "ar": t.body_ar},
                          "wa_template": {"en": t.wa_template_en, "ar": t.wa_template_ar}} for t in MessageTemplate.objects.all()])

    def put(self, request, key):
        d = request.data
        t, _created = MessageTemplate.objects.get_or_create(key=key, channel=d.get("channel", "any"), defaults={"body_en": "", "body_ar": ""})
        t.subject_en, t.subject_ar = (d.get("subject") or {}).get("en", t.subject_en), (d.get("subject") or {}).get("ar", t.subject_ar)
        t.body_en, t.body_ar = (d.get("body") or {}).get("en", t.body_en), (d.get("body") or {}).get("ar", t.body_ar)
        t.wa_template_en, t.wa_template_ar = (d.get("wa_template") or {}).get("en", t.wa_template_en), (d.get("wa_template") or {}).get("ar", t.wa_template_ar)
        t.save()
        return Response({"key": t.key})


# ------------------------------------------------------------------------------ per-document / per-person reminders
LEAD_CHOICES = (90, 60, 30, 7)


def _account_lead_days(user) -> list[int]:
    return sorted(get_prefs(user).lead_days or LEAD_CHOICES, reverse=True)


def _clean_lead_days(value) -> list[int]:
    if value is None:
        return []
    if not isinstance(value, list):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"lead_days": [_("Use a list of 90, 60, 30 or 7.")]})
    try:
        days = {int(v) for v in value}
    except (TypeError, ValueError):
        days = {-1}
    if not days <= set(LEAD_CHOICES):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"lead_days": [_("Use 90, 60, 30 or 7.")]})
    return sorted(days, reverse=True)


def reminder_dict(kind: str, target, user, doc: Document | None = None) -> dict:
    """``kind`` is document | employee | family_member. ``own`` tells whether the target has its own row; effective values include inheritance."""
    row = ReminderSetting.objects.filter(**{kind: target}).first()
    account = _account_lead_days(user)
    if doc is not None:
        eff = expiry.resolve_reminder(doc)
        lead = eff["lead_days"] if eff["lead_days"] is not None else account
        enabled, source = eff["enabled"], eff["source"]
    else:
        enabled = row.enabled if row else True
        lead = sorted(row.lead_days, reverse=True) if row and row.lead_days else account
        source = kind if row and (not row.enabled or row.lead_days) else "account"
    data = {"target": {"type": kind, "id": target.pk}, "enabled": enabled, "lead_days": lead, "own": row is not None, "own_lead_days": (row.lead_days if row else []),
            "source": source, "account_lead_days": account, "available_lead_days": list(LEAD_CHOICES), "updated_at": row.updated_at if row else None}
    if doc is not None:
        data["document_id"] = doc.pk
        data["next_reminder"] = expiry.next_reminder(doc, lead) if enabled else None
    return data


class _ReminderBase(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    kind = "document"

    def target(self, request, pk):  # pragma: no cover - overridden
        raise NotImplementedError

    def doc_for(self, target):
        return target if self.kind == "document" else None

    def get(self, request, pk):
        t = self.target(request, pk)
        return Response(reminder_dict(self.kind, t, request.user, self.doc_for(t)))

    def put(self, request, pk):
        t = self.target(request, pk)
        d = request.data
        if "enabled" in d and not isinstance(d["enabled"], bool):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"enabled": [_("Must be true or false.")]})
        lead = _clean_lead_days(d["lead_days"]) if "lead_days" in d else None
        row, _created = ReminderSetting.objects.get_or_create(**{self.kind: t})
        if "enabled" in d:
            row.enabled = d["enabled"]
        if lead is not None:
            row.lead_days = lead
        row.updated_by = request.user
        row.save()
        audit("reminder.updated", request=request, obj=row, company=get_context(request).company, target=self.kind, target_id=t.pk, enabled=row.enabled, lead_days=row.lead_days)
        return Response(reminder_dict(self.kind, t, request.user, self.doc_for(t)))

    patch = put

    def delete(self, request, pk):
        """Back to the account preference."""
        t = self.target(request, pk)
        n, _x = ReminderSetting.objects.filter(**{self.kind: t}).delete()
        if n:
            audit("reminder.reset", request=request, entity_type="ReminderSetting", company=get_context(request).company, target=self.kind, target_id=t.pk)
        return Response(reminder_dict(self.kind, t, request.user, self.doc_for(t)))


def _scoped_doc(request, pk) -> Document:
    ctx = get_context(request)
    qs = Document.objects.filter(deleted_at__isnull=True).select_related("document_type", "employee", "family_member", "company", "individual")
    doc = scope_queryset(qs, ctx, "company", "individual", "employee").filter(pk=pk).first()
    if doc is None:
        raise not_found()
    return doc


class DocumentReminderView(_ReminderBase):
    """GET/PUT/PATCH/DELETE /documents/{id}/reminder/ ``{enabled?, lead_days?[90,60,30,7]}``; DELETE resets to the person's or the account's setting."""

    perm_map = {"get": "documents.view", "*": "documents.upload"}
    kind = "document"

    def target(self, request, pk):
        return _scoped_doc(request, pk)


class FamilyReminderView(_ReminderBase):
    perm_map = {"get": "documents.view", "*": "family.manage"}
    kind = "family_member"

    def target(self, request, pk):
        from clients.models import FamilyMember

        f = scope_queryset(FamilyMember.objects.filter(deleted_at__isnull=True), get_context(request), None, "individual").filter(pk=pk).first()
        if f is None:
            raise not_found()
        return f


class EmployeeReminderView(_ReminderBase):
    perm_map = {"get": ("employees.view", "employees.view_self"), "*": "employees.manage"}
    kind = "employee"

    def target(self, request, pk):
        from clients.models import Employee

        e = scope_queryset(Employee.objects.filter(deleted_at__isnull=True), get_context(request), "company", None, "pk").filter(pk=pk).first()
        if e is None:
            raise not_found()
        return e


class ReminderList(APIView):
    """Every reminder setting of the acting account (documents, family members, employees)."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": ("documents.view", "employees.view_self")}

    def get(self, request):
        ctx = get_context(request)
        rows = ReminderSetting.objects.select_related("document", "employee", "family_member")
        if ctx.company is not None:
            rows = rows.filter(Q(document__company=ctx.company) | Q(employee__company=ctx.company))
            if ctx.membership.role == "employee":
                rows = rows.filter(Q(document__employee_id=ctx.membership.employee_id) | Q(employee_id=ctx.membership.employee_id))
        elif ctx.individual is not None:
            rows = rows.filter(Q(document__individual=ctx.individual) | Q(family_member__individual=ctx.individual))
        else:
            rows = rows.none()
        out = []
        for r in rows:
            kind = "document" if r.document_id else "employee" if r.employee_id else "family_member"
            out.append({"target": {"type": kind, "id": getattr(r, f"{kind}_id")}, "enabled": r.enabled, "lead_days": r.lead_days, "updated_at": r.updated_at})
        return Response({"count": len(out), "results": out, "account_lead_days": _account_lead_days(request.user), "available_lead_days": list(LEAD_CHOICES)})


class DocumentRemindNow(APIView):
    """POST /documents/{id}/remind/: send the expiry reminder for this document now to the owners (once per hour per person)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.upload"

    def post(self, request, pk):
        doc = _scoped_doc(request, pk)
        return Response(expiry.remind_now(doc, by=request.user, request=request))


class StaffDocumentRemind(APIView):
    """POST /staff/documents/{id}/remind/: staff nudge a client about a document."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.expiry.view"

    def post(self, request, pk):
        doc = Document.objects.filter(pk=pk, deleted_at__isnull=True).select_related("document_type", "employee", "family_member", "company", "individual").first()
        if doc is None:
            raise not_found()
        return Response(expiry.remind_now(doc, by=request.user, request=request, staff=True))
