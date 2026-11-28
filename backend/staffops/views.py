from __future__ import annotations

import datetime as dt

from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from audit.services import log as audit
from catalogue.models import LifecycleStage, Service
from clients.models import Company, Individual
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.tenancy import get_context
from core.utils import today
from core.views import paginate, parse_date
from requests_app.models import Request

from . import services
from .models import LifecycleCampaign, StaffTask, UpsellDismissal


# ------------------------------------------------------------------------------ tasks
def task_dict(t: StaffTask) -> dict:
    due = t.due_date
    return {"id": t.id, "title": t.title, "notes": t.notes, "due_date": due, "overdue": bool(due and t.done_at is None and due < today()), "done": t.done_at is not None, "done_at": t.done_at,
            "assignee": {"id": t.assignee_id, "name": t.assignee.full_name}, "created_by": {"id": t.created_by_id, "name": t.created_by.full_name} if t.created_by_id else None,
            "request": t.request.ref if t.request_id else None,
            "company": {"id": t.company_id, "name": t.company.name} if t.company_id else None, "individual": {"id": t.individual_id, "name": t.individual.name} if t.individual_id else None,
            "created_at": t.created_at}


def _tasks_qs(request):
    ctx = get_context(request)
    qs = StaffTask.objects.select_related("assignee", "created_by", "request", "company", "individual")
    if ctx.has("staff.tasks.all") and request.query_params.get("scope") == "all":
        return qs
    return qs.filter(Q(assignee=request.user) | Q(created_by=request.user))


def _apply_task(t: StaffTask, d, by, creating: bool) -> None:
    errors: dict = {}
    if "title" in d or creating:
        title = str(d.get("title") or "").strip()
        if not 1 <= len(title) <= 200:
            errors["title"] = [_("Enter a title (up to 200 characters).")]
        t.title = title
    if "notes" in d:
        t.notes = str(d.get("notes") or "")[:2000]
    if "due_date" in d:
        t.due_date = parse_date(d["due_date"], "due_date")
    if "assignee" in d or creating:
        raw = d.get("assignee")
        if raw in (None, ""):
            t.assignee = by
        else:
            u = User.objects.filter(pk=raw, kind="staff", is_active=True).first() if str(raw).isdigit() else None
            if u is None:
                errors["assignee"] = [_("Unknown staff member.")]
            else:
                t.assignee = u
    if "request" in d:
        if d["request"] in (None, ""):
            t.request = None
        else:
            r = Request.objects.filter(ref=str(d["request"])).first()
            if r is None:
                errors["request"] = [_("Unknown request.")]
            t.request = r
    if "company" in d:
        c = Company.objects.filter(pk=d["company"]).first() if str(d["company"] or "").isdigit() else None
        if d["company"] not in (None, "") and c is None:
            errors["company"] = [_("Unknown company.")]
        t.company = c
    if "individual" in d:
        i = Individual.objects.filter(pk=d["individual"]).first() if str(d["individual"] or "").isdigit() else None
        if d["individual"] not in (None, "") and i is None:
            errors["individual"] = [_("Unknown individual.")]
        t.individual = i
    if errors:
        raise APIError("validation_error", _("Some fields are not valid."), 400, errors)
    if t.request_id and not t.company_id and not t.individual_id:  # a task about a request follows the request's client
        t.company, t.individual = t.request.company, t.request.individual


def _notify_assignee(t: StaffTask, by, request) -> None:
    if t.assignee_id != by.pk:
        from notifications.services import notify

        notify(t.assignee, "system", tone="info", title_en=f"{by.full_name} assigned you a task: {t.title}", title_ar=f"أسند إليك {by.full_name} مهمة: {t.title}", link="/staff/tasks",
               dedupe_key=f"task-assigned-{t.pk}-{t.assignee_id}", channels=("in_app",))


class StaffTasks(APIView):
    """``GET /staff/tasks/`` My tasks (assigned to me or created by me); ``?scope=all`` (manager/admin) lists everyone's. Filters ``?status=open|done|all`` (default open),
    ``?due=overdue|today|week``, ``?assignee=``, ``?request=`` ``?company=``. ``POST`` creates ``{title, notes?, due_date?, assignee? (default me), request? (ref), company?, individual?}``."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.tasks"

    def get(self, request):
        qs = _tasks_qs(request)
        qp = request.query_params
        status = qp.get("status", "open")
        if status == "open":
            qs = qs.filter(done_at__isnull=True)
        elif status == "done":
            qs = qs.filter(done_at__isnull=False)
        if qp.get("due") == "overdue":
            qs = qs.filter(done_at__isnull=True, due_date__lt=today())
        elif qp.get("due") == "today":
            qs = qs.filter(due_date=today())
        elif qp.get("due") == "week":
            qs = qs.filter(due_date__range=(today(), today() + dt.timedelta(days=7)))
        for key, field in (("assignee", "assignee_id"), ("company", "company_id")):
            if qp.get(key):
                qs = qs.filter(**{field: qp[key]})
        if qp.get("request"):
            qs = qs.filter(request__ref=qp["request"])
        return paginate(request, list(qs), task_dict)

    def post(self, request):
        t = StaffTask(created_by=request.user)
        _apply_task(t, request.data, request.user, True)
        t.save()
        audit("task.created", request=request, obj=t, assignee=t.assignee_id, request_ref=t.request.ref if t.request_id else "")
        _notify_assignee(t, request.user, request)
        return Response(task_dict(t), status=201)


class StaffTaskDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.tasks"

    def _t(self, request, pk) -> StaffTask:
        t = _tasks_qs(request).filter(pk=pk).first()
        if t is None and get_context(request).has("staff.tasks.all"):
            t = StaffTask.objects.filter(pk=pk).first()
        if t is None:
            raise not_found()
        return t

    def get(self, request, pk):
        return Response(task_dict(self._t(request, pk)))

    def patch(self, request, pk):
        t = self._t(request, pk)
        before = t.assignee_id
        _apply_task(t, request.data, request.user, False)
        t.save()
        audit("task.updated", request=request, obj=t)
        if t.assignee_id != before:
            _notify_assignee(t, request.user, request)
        return Response(task_dict(t))

    def delete(self, request, pk):
        t = self._t(request, pk)
        if t.created_by_id != request.user.pk and not get_context(request).has("staff.tasks.all"):
            raise APIError("permission_denied", _("You do not have permission to do this."), 403)
        audit("task.deleted", request=request, obj=t)
        t.delete()
        return Response(status=204)


class StaffTaskComplete(StaffTaskDetail):
    """``POST /staff/tasks/{id}/complete/`` ``{undo?: true}`` ticks or un-ticks the task."""

    def post(self, request, pk):
        t = self._t(request, pk)
        if request.data.get("undo") is True:
            t.done_at, t.done_by = None, None
        elif t.done_at is None:
            t.done_at, t.done_by = timezone.now(), request.user
        t.save()
        audit("task.completed" if t.done_at else "task.reopened", request=request, obj=t)
        return Response(task_dict(t))


# ------------------------------------------------------------------------------ lifecycle
class StaffLifecycle(APIView):
    """``GET /staff/lifecycle/`` per-stage client counts and potential revenue (``?include_demo=1`` includes demo clients)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.catalogue.view"

    def get(self, request):
        return Response(services.lifecycle_report(request.query_params.get("include_demo") in ("1", "true")))


def campaign_dict(c: LifecycleCampaign) -> dict:
    return {"id": c.id, "kind": c.kind, "stage": c.stage_slug, "title": {"en": c.title_en, "ar": c.title_ar or c.title_en}, "body": {"en": c.body_en, "ar": c.body_ar or c.body_en},
            "service": c.service.slug if c.service_id else None, "status": c.status, "recipients": c.recipients, "sent_at": c.sent_at, "created_at": c.created_at,
            "created_by": c.created_by.full_name if c.created_by_id else None}


class StaffCampaigns(APIView):
    """``GET /staff/lifecycle/campaigns/`` (``staff.catalogue.view``); ``POST`` (``staff.companies.edit``) ``{kind, stage, title_en, title_ar?, body_en, body_ar?, service?}`` creates a draft."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.catalogue.view", "post": "staff.companies.edit"}

    def get(self, request):
        qs = LifecycleCampaign.objects.select_related("created_by", "service")
        if request.query_params.get("stage"):
            qs = qs.filter(stage_slug=request.query_params["stage"])
        return paginate(request, list(qs), campaign_dict)

    def post(self, request):
        d = request.data
        errors: dict = {}
        kind, stage = d.get("kind"), d.get("stage")
        if kind not in ("company", "employee") or not LifecycleStage.objects.filter(kind=kind, slug=stage or "").exists():
            errors["stage"] = [_("Unknown lifecycle stage.")]
        title, body = str(d.get("title_en") or "").strip(), str(d.get("body_en") or "").strip()
        if not title or len(title) > 200:
            errors["title_en"] = [_("Enter a title (up to 200 characters).")]
        if not body or len(body) > 500:
            errors["body_en"] = [_("Enter the message (up to 500 characters).")]
        service = None
        if d.get("service"):
            service = Service.objects.filter(slug=d["service"], active=True).first()
            if service is None:
                errors["service"] = [_("Unknown service.")]
        if errors:
            raise APIError("validation_error", _("Some fields are not valid."), 400, errors)
        c = LifecycleCampaign.objects.create(kind=kind, stage_slug=stage, title_en=title, title_ar=str(d.get("title_ar") or "")[:200], body_en=body, body_ar=str(d.get("body_ar") or "")[:500],
                                             service=service, created_by=request.user)
        audit("lifecycle.campaign_created", request=request, obj=c, stage=stage, kind=kind)
        return Response(campaign_dict(c), status=201)


class StaffCampaignSend(APIView):
    """``POST /staff/lifecycle/campaigns/{id}/send/`` ``{dry_run?: true, include_demo?}`` -> ``{dry_run, recipients, companies}``. A sent campaign cannot be sent twice."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.companies.edit"

    def post(self, request, pk):
        c = LifecycleCampaign.objects.filter(pk=pk).first()
        if c is None:
            raise not_found()
        d = request.data
        return Response(services.send_campaign(c, request.user, include_demo=d.get("include_demo") is True, dry_run=d.get("dry_run") is True, request=request))


# ------------------------------------------------------------------------------ upsell dismiss
class StaffUpsellDismiss(APIView):
    """``POST /staff/upsell/dismiss/`` ``{key, days?}`` hides one suggestion for this staff member (``key`` is the item's ``key``; ``days`` omitted = until undone);
    ``DELETE`` with the same ``key`` (body or ``?key=``) brings it back."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.upsell.view"

    def post(self, request):
        key = str(request.data.get("key") or "").strip()
        if not key or len(key) > 80:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"key": [_("This field is required.")]})
        until = None
        if request.data.get("days") not in (None, ""):
            try:
                days = int(request.data["days"])
                assert 1 <= days <= 365
            except (ValueError, TypeError, AssertionError):
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"days": [_("Use 1 to 365 days.")]})
            until = today() + dt.timedelta(days=days)
        UpsellDismissal.objects.update_or_create(user=request.user, key=key, defaults={"until": until})
        return Response({"key": key, "dismissed": True, "until": until})

    def delete(self, request):
        key = str(request.data.get("key") or request.query_params.get("key") or "").strip()
        n, _x = UpsellDismissal.objects.filter(user=request.user, key=key).delete()
        return Response({"key": key, "dismissed": False, "removed": n})
