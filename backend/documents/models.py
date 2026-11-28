from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from core.models import SoftDeletable, TimeStamped


class StoredFile(TimeStamped):
    """One uploaded blob in private storage. Everything file-like (documents, receipts, attachments) points here."""

    PURPOSES = [("document", "document"), ("message", "message"), ("receipt", "receipt"), ("proof", "proof"),
                ("circular", "circular"), ("template", "template"), ("other", "other")]
    SCAN = [("not_scanned", "not_scanned"), ("clean", "clean"), ("infected", "infected"), ("error", "error")]

    storage_key = models.CharField(max_length=200, unique=True)
    original_name = models.CharField(max_length=255)
    safe_name = models.CharField(max_length=120)
    content_type = models.CharField(max_length=60)
    extension = models.CharField(max_length=6)
    size = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64, db_index=True)
    uploader = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    uploader_label = models.CharField(max_length=160, blank=True, help_text="set for token based uploads (employee link)")
    purpose = models.CharField(max_length=10, choices=PURPOSES, default="document")
    scan_status = models.CharField(max_length=12, choices=SCAN, default="not_scanned")
    thumb_key = models.CharField(max_length=200, blank=True)
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    deleted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return self.original_name


class Document(SoftDeletable, TimeStamped):
    """A vault entry (e.g. "Rahim's QID") with its expiry and a version history of files."""

    REVIEW = [("none", "none"), ("pending", "pending"), ("approved", "approved"), ("rejected", "rejected")]
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="documents")
    employee = models.ForeignKey("clients.Employee", null=True, blank=True, on_delete=models.CASCADE, related_name="documents")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="documents")
    family_member = models.ForeignKey("clients.FamilyMember", null=True, blank=True, on_delete=models.CASCADE, related_name="documents")
    document_type = models.ForeignKey("catalogue.DocumentType", on_delete=models.PROTECT, related_name="documents")
    title = models.CharField(max_length=200, blank=True)
    number = models.CharField(max_length=60, blank=True)
    issued_on = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    expiry_confirmed = models.BooleanField(default=False, help_text="staff/client confirmed the date; only confirmed dates feed the radar")
    review_status = models.CharField(max_length=10, choices=REVIEW, default="none")
    notes = models.CharField(max_length=300, blank=True)

    class Meta:
        indexes = [models.Index(fields=["company", "expiry_date"]), models.Index(fields=["individual", "expiry_date"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(company__isnull=False) | models.Q(individual__isnull=False), name="document_has_owner"),
        ]

    def __str__(self) -> str:
        return f"{self.document_type_id} #{self.pk}"

    @property
    def owner_label(self) -> str:
        if self.employee_id:
            return self.employee.name
        if self.family_member_id:
            return self.family_member.name
        if self.individual_id:
            return self.individual.name
        return self.company.name if self.company_id else ""

    @property
    def current_file(self):
        return self.files.filter(is_current=True).select_related("file").first()


class DocumentFile(TimeStamped):
    """A version of a document's file (re-uploads add a version, nothing is overwritten)."""

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="files")
    file = models.ForeignKey(StoredFile, on_delete=models.PROTECT, related_name="document_versions")
    version = models.PositiveIntegerField()
    is_current = models.BooleanField(default=True)
    page_count = models.PositiveSmallIntegerField(null=True, blank=True)
    review_status = models.CharField(max_length=10, default="pending", choices=Document.REVIEW)

    class Meta:
        ordering = ["document", "-version"]
        unique_together = [("document", "version")]


class RejectionReason(models.Model):
    code = models.SlugField(unique=True)
    name_en = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort", "code"]


class DocumentRequest(TimeStamped):
    """A document slot we need from a client: required by a service, asked by staff, or by a government update."""

    REQUESTED, UPLOADED, UNDER_REVIEW, APPROVED, REJECTED, WAIVED = "requested", "uploaded", "under_review", "approved", "rejected", "waived"
    STATUSES = [(s, s) for s in (REQUESTED, UPLOADED, UNDER_REVIEW, APPROVED, REJECTED, WAIVED)]
    SOURCES = [("service", "service"), ("staff", "staff"), ("update", "update")]

    request = models.ForeignKey("requests_app.Request", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    item = models.ForeignKey("requests_app.RequestItem", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    subject_employee = models.ForeignKey("clients.Employee", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    subject_family = models.ForeignKey("clients.FamilyMember", null=True, blank=True, on_delete=models.CASCADE, related_name="document_requests")
    document_type = models.ForeignKey("catalogue.DocumentType", on_delete=models.PROTECT, related_name="document_requests")
    required = models.BooleanField(default=True)
    source = models.CharField(max_length=10, choices=SOURCES, default="service")
    update = models.ForeignKey("updates.GovernmentUpdate", null=True, blank=True, on_delete=models.SET_NULL, related_name="document_requests")
    renewal_task = models.ForeignKey("updates.RenewalTask", null=True, blank=True, on_delete=models.SET_NULL, related_name="document_requests")
    note = models.TextField(blank=True)
    instructions_en = models.CharField(max_length=400, blank=True)
    instructions_ar = models.CharField(max_length=400, blank=True)
    template_file = models.ForeignKey(StoredFile, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=14, choices=STATUSES, default=REQUESTED, db_index=True)
    document = models.ForeignKey(Document, null=True, blank=True, on_delete=models.SET_NULL, related_name="fulfils")
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    uploaded_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.ForeignKey(RejectionReason, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    rejection_text = models.CharField(max_length=400, blank=True)
    waived_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    waived_reason = models.CharField(max_length=400, blank=True)
    waived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["due_date", "id"]
        indexes = [models.Index(fields=["company", "status"]), models.Index(fields=["individual", "status"])]

    def __str__(self) -> str:
        return f"{self.document_type_id} [{self.status}]"

    @property
    def open(self) -> bool:
        return self.status in (self.REQUESTED, self.REJECTED)

    @property
    def overdue(self) -> bool:
        return bool(self.due_date and self.open and self.due_date < timezone.localdate())


class DocumentReview(TimeStamped):
    document_request = models.ForeignKey(DocumentRequest, on_delete=models.CASCADE, related_name="reviews")
    document_file = models.ForeignKey(DocumentFile, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviews")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.CharField(max_length=10, choices=[("approved", "approved"), ("rejected", "rejected")])
    reason = models.ForeignKey(RejectionReason, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reason_text = models.CharField(max_length=400, blank=True)

    class Meta:
        ordering = ["-created_at"]


class DocumentReminder(TimeStamped):
    """Marks a deadline reminder as sent, so reminder jobs are idempotent."""

    document_request = models.ForeignKey(DocumentRequest, on_delete=models.CASCADE, related_name="reminders")
    kind = models.CharField(max_length=20)  # before_7 | before_3 | before_1 | overdue | escalated

    class Meta:
        unique_together = [("document_request", "kind")]


class ExtractionResult(TimeStamped):
    """Fields read from a document image (OCR). Only confirmed expiry dates feed the radar."""

    document_file = models.ForeignKey(DocumentFile, on_delete=models.CASCADE, related_name="extractions")
    engine = models.CharField(max_length=30)
    fields = models.JSONField(default=dict)
    confidence = models.FloatField(default=0.0)
    status = models.CharField(max_length=10, default="pending", choices=[("pending", "pending"), ("confirmed", "confirmed"), ("discarded", "discarded")])
    confirmed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
