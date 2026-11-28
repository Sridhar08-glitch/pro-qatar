from __future__ import annotations

import datetime as dt

from django.conf import settings
from django.db import models
from django.utils import timezone

from core.models import TimeStamped

STATUSES = ["needs-docs", "in-progress", "waiting", "ready", "done", "on-hold"]
OPEN_STATUSES = ["needs-docs", "in-progress", "waiting", "ready", "on-hold"]


class Request(TimeStamped):
    PRIORITIES = [("normal", "normal"), ("high", "high"), ("urgent", "urgent")]
    APPROVAL = [("none", "none"), ("pending", "pending"), ("approved", "approved"), ("rejected", "rejected")]

    ref = models.CharField(max_length=20, unique=True)
    service = models.ForeignKey("catalogue.Service", null=True, blank=True, on_delete=models.PROTECT, related_name="requests")
    service_version = models.ForeignKey("catalogue.ServiceVersion", null=True, blank=True, on_delete=models.PROTECT, related_name="requests")
    bundle = models.ForeignKey("catalogue.Bundle", null=True, blank=True, on_delete=models.PROTECT, related_name="requests")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.PROTECT, related_name="requests")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.PROTECT, related_name="requests")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    stage = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, default="in-progress", db_index=True)
    priority = models.CharField(max_length=8, choices=PRIORITIES, default="normal")
    officer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="handled_requests")
    opened_at = models.DateTimeField(default=timezone.now)
    stage_entered_at = models.DateTimeField(default=timezone.now)
    eta_date = models.DateField(null=True, blank=True)
    sla_due_date = models.DateField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    on_hold_reason = models.CharField(max_length=300, blank=True)
    note_for_client = models.CharField(max_length=500, blank=True)
    internal_summary = models.TextField(blank=True)
    escalated = models.BooleanField(default=False)
    quantity = models.PositiveSmallIntegerField(default=1, help_text="number of subjects (bulk renewals)")
    # money snapshot (minor units)
    fee_minor = models.PositiveIntegerField(default=0)
    gov_fee_minor = models.PositiveIntegerField(default=0)
    discount_minor = models.PositiveIntegerField(default=0)
    approval_status = models.CharField(max_length=10, choices=APPROVAL, default="none")
    time_spent_minutes = models.PositiveIntegerField(default=0)
    rating = models.PositiveSmallIntegerField(null=True, blank=True)
    rating_comment = models.CharField(max_length=500, blank=True)
    rated_at = models.DateTimeField(null=True, blank=True)
    renewal_of = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.SET_NULL, related_name="renewal_requests")

    class Meta:
        ordering = ["-opened_at", "-id"]
        indexes = [models.Index(fields=["company", "status"]), models.Index(fields=["individual", "status"]),
                   models.Index(fields=["officer", "status"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(company__isnull=False) | models.Q(individual__isnull=False), name="request_has_owner"),
            models.CheckConstraint(condition=models.Q(service__isnull=False) | models.Q(bundle__isnull=False), name="request_has_service_or_bundle"),
        ]

    def __str__(self) -> str:
        return self.ref

    @property
    def is_open(self) -> bool:
        return self.status != "done"

    @property
    def total_minor(self) -> int:
        return self.fee_minor + self.gov_fee_minor - self.discount_minor

    @property
    def sla_breached(self) -> bool:
        return bool(self.is_open and self.stage < 5 and self.sla_due_date and self.sla_due_date < timezone.localdate())


class RequestSubject(models.Model):
    """Who the request is for (employees or family members; bulk requests have many)."""

    request = models.ForeignKey(Request, on_delete=models.CASCADE, related_name="subjects")
    employee = models.ForeignKey("clients.Employee", null=True, blank=True, on_delete=models.PROTECT, related_name="request_subjects")
    family_member = models.ForeignKey("clients.FamilyMember", null=True, blank=True, on_delete=models.PROTECT, related_name="request_subjects")
    label = models.CharField(max_length=160, blank=True, help_text="free text subject (e.g. a new hire not yet created)")


class RequestItem(models.Model):
    """One service inside a bundle request, with its own stage."""

    request = models.ForeignKey(Request, on_delete=models.CASCADE, related_name="items")
    service = models.ForeignKey("catalogue.Service", on_delete=models.PROTECT, related_name="+")
    service_version = models.ForeignKey("catalogue.ServiceVersion", null=True, on_delete=models.PROTECT, related_name="+")
    stage = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, default="in-progress")
    fee_minor = models.PositiveIntegerField(default=0)
    gov_fee_minor = models.PositiveIntegerField(default=0)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["request", "sort"]


class StageHistory(models.Model):
    """Full audit trail of stage/status changes (also records assignment and escalation events)."""

    request = models.ForeignKey(Request, on_delete=models.CASCADE, related_name="history")
    item = models.ForeignKey(RequestItem, null=True, blank=True, on_delete=models.CASCADE, related_name="history")
    kind = models.CharField(max_length=16, default="stage", choices=[(k, k) for k in ("created", "stage", "status", "assigned", "escalated", "priority", "approval", "reopened", "version", "delivery")])
    from_stage = models.PositiveSmallIntegerField(null=True, blank=True)
    to_stage = models.PositiveSmallIntegerField(null=True, blank=True)
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12, blank=True)
    note = models.CharField(max_length=500, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]


class Message(models.Model):
    """Thread between client and officer. ``internal`` messages are staff notes, never shown to clients."""

    request = models.ForeignKey(Request, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    author_side = models.CharField(max_length=6, choices=[("client", "client"), ("staff", "staff")])
    internal = models.BooleanField(default=False)
    body = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]


class MessageAttachment(models.Model):
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="attachments")
    file = models.ForeignKey("documents.StoredFile", on_delete=models.PROTECT, related_name="+")


class Approval(models.Model):
    """Manager approval required above a company threshold before a request starts."""

    request = models.OneToOneField(Request, on_delete=models.CASCADE, related_name="approval")
    amount_minor = models.PositiveIntegerField()
    threshold_minor = models.PositiveIntegerField()
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=10, default="pending", choices=[("pending", "pending"), ("approved", "approved"), ("rejected", "rejected")])
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Delivery(models.Model):
    request = models.OneToOneField(Request, on_delete=models.CASCADE, related_name="delivery")
    method = models.CharField(max_length=10, default="courier", choices=[("pickup", "pickup"), ("courier", "courier")])
    status = models.CharField(max_length=12, default="pending", choices=[(s, s) for s in ("pending", "packed", "out", "delivered")])
    address = models.CharField(max_length=300, blank=True)
    courier_name = models.CharField(max_length=120, blank=True)
    courier_phone = models.CharField(max_length=24, blank=True)
    delivery_code = models.CharField(max_length=8, blank=True)
    scheduled_for = models.DateField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    steps = models.JSONField(default=list, blank=True)  # [{"key","en","ar","at"}]


class CannedReply(models.Model):
    key = models.SlugField(unique=True)
    title_en = models.CharField(max_length=120)
    title_ar = models.CharField(max_length=120)
    body_en = models.TextField()
    body_ar = models.TextField()
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort", "key"]


class SavedView(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_views")
    scope = models.CharField(max_length=20, default="queue")  # queue | companies
    name = models.CharField(max_length=80)
    filters = models.JSONField(default=dict)
    shared = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
