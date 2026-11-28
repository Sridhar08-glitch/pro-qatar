"""Government updates: staff-authored notices that change service requirements and fan out to clients."""
from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import TimeStamped


class GovernmentUpdate(TimeStamped):
    DRAFT, PUBLISHED, SUPERSEDED, WITHDRAWN = "draft", "published", "superseded", "withdrawn"
    STATUSES = [(s, s) for s in (DRAFT, PUBLISHED, SUPERSEDED, WITHDRAWN)]
    TYPES = [("new_document", "new_document"), ("document_removed", "document_removed"), ("fee_change", "fee_change"),
             ("process_change", "process_change"), ("deadline", "deadline"), ("service_suspended", "service_suspended")]
    SEVERITIES = [("info", "info"), ("important", "important"), ("critical", "critical")]

    title_en = models.CharField(max_length=250)
    title_ar = models.CharField(max_length=250, blank=True)
    body_en = models.TextField(blank=True)
    body_ar = models.TextField(blank=True)
    authority = models.ForeignKey("catalogue.Authority", on_delete=models.PROTECT, related_name="updates")
    reference_no = models.CharField(max_length=80, blank=True)
    source_url = models.URLField(blank=True)
    attachment = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    update_type = models.CharField(max_length=20, choices=TYPES, default="new_document")
    severity = models.CharField(max_length=10, choices=SEVERITIES, default="important")
    status = models.CharField(max_length=12, choices=STATUSES, default=DRAFT, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    effective_date = models.DateField(null=True, blank=True)
    client_deadline = models.DateField(null=True, blank=True)
    is_public = models.BooleanField(default=False, help_text="public announcement on the website (otherwise clients only)")
    # Audience chosen at publish time: subset of open_requests | upcoming_renewals | past_users
    audience = models.JSONField(default=list, blank=True)
    renewal_window_days = models.PositiveSmallIntegerField(default=90)
    reopen_open_requests = models.BooleanField(default=False, help_text="re-open open requests under the new version")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    published_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    superseded_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="supersedes")
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    withdrawn_reason = models.CharField(max_length=400, blank=True)
    fanout_completed_at = models.DateTimeField(null=True, blank=True)
    # provenance (research drafts): staff verify before publishing
    confidence = models.CharField(max_length=10, default="unverified", choices=[("high", "high"), ("medium", "medium"), ("low", "low"), ("unverified", "unverified")])
    sources = models.JSONField(default=list, blank=True)
    needs_verification = models.JSONField(default=list, blank=True)
    origin = models.CharField(max_length=20, default="staff", choices=[("staff", "staff"), ("research", "research")])

    class Meta:
        ordering = ["-published_at", "-id"]

    def __str__(self) -> str:
        return self.title_en


class UpdateServiceChange(models.Model):
    """The change set for ONE service (an update affects many services)."""

    update = models.ForeignKey(GovernmentUpdate, on_delete=models.CASCADE, related_name="changes")
    service = models.ForeignKey("catalogue.Service", on_delete=models.CASCADE, related_name="update_changes")
    fee_minor = models.PositiveIntegerField(null=True, blank=True)
    gov_fee_estimate_minor = models.PositiveIntegerField(null=True, blank=True)
    days_min = models.PositiveSmallIntegerField(null=True, blank=True)
    days_max = models.PositiveSmallIntegerField(null=True, blank=True)
    extra_step_en = models.CharField(max_length=200, blank=True)
    extra_step_ar = models.CharField(max_length=200, blank=True)
    blocks_progress = models.BooleanField(default=True, help_text="open requests go back to 'documents needed' until the new documents are in")
    suspended = models.BooleanField(default=False)
    version = models.ForeignKey("catalogue.ServiceVersion", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        unique_together = [("update", "service")]


class UpdateDocumentChange(models.Model):
    ADD, REMOVE = "add", "remove"
    change = models.ForeignKey(UpdateServiceChange, on_delete=models.CASCADE, related_name="documents")
    document_type = models.ForeignKey("catalogue.DocumentType", on_delete=models.PROTECT, related_name="+")
    action = models.CharField(max_length=6, choices=[(ADD, ADD), (REMOVE, REMOVE)])
    required = models.BooleanField(default=True)
    instructions_en = models.CharField(max_length=400, blank=True)
    instructions_ar = models.CharField(max_length=400, blank=True)
    template_file = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        unique_together = [("change", "document_type", "action")]


class UpdateNotice(TimeStamped):
    """Feed item: this update concerns this client (one per client per update)."""

    update = models.ForeignKey(GovernmentUpdate, on_delete=models.CASCADE, related_name="notices")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="update_notices")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="update_notices")
    reasons = models.JSONField(default=list, blank=True)  # ["open_request", "renewal", "past_user"]

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["update", "company"], condition=models.Q(company__isnull=False), name="uniq_notice_company"),
            models.UniqueConstraint(fields=["update", "individual"], condition=models.Q(individual__isnull=False), name="uniq_notice_individual"),
        ]


class UpdateRead(models.Model):
    notice = models.ForeignKey(UpdateNotice, on_delete=models.CASCADE, related_name="reads")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("notice", "user")]


class FanOutRecord(models.Model):
    """Idempotency ledger: one row per unit of fan-out work already performed."""

    update = models.ForeignKey(GovernmentUpdate, on_delete=models.CASCADE, related_name="fanout")
    key = models.CharField(max_length=120)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("update", "key")]


class RenewalTask(TimeStamped):
    """A pre-filled renewal for something expiring soon, already listing the (new) required documents."""

    OPEN, REQUESTED, DONE, DISMISSED = "open", "requested", "done", "dismissed"
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="renewal_tasks")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="renewal_tasks")
    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="renewal_tasks")
    service = models.ForeignKey("catalogue.Service", on_delete=models.CASCADE, related_name="+")
    service_version = models.ForeignKey("catalogue.ServiceVersion", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    update = models.ForeignKey(GovernmentUpdate, null=True, blank=True, on_delete=models.SET_NULL, related_name="renewal_tasks")
    due_on = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=10, default=OPEN, choices=[(s, s) for s in (OPEN, REQUESTED, DONE, DISMISSED)])
    request = models.ForeignKey("requests_app.Request", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["due_on"]
        unique_together = [("document", "update")]


class UpdateDismissal(models.Model):
    """A user hid this notice from their feed (per user, undoable). The notice itself and other users are unaffected."""

    notice = models.ForeignKey(UpdateNotice, on_delete=models.CASCADE, related_name="dismissals")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    dismissed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("notice", "user")]
