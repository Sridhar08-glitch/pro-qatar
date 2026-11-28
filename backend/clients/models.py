from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from core.models import SoftDeletable, TimeStamped

PLANS = [("payg", _("Pay as you go")), ("business-care", _("Business Care")), ("enterprise", _("Enterprise"))]
LIFECYCLE_PHASES = [("recruit", "recruit"), ("arrive", "arrive"), ("renew", "renew"), ("move", "move"), ("exit", "exit")]


class Company(TimeStamped):
    name = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200, blank=True)
    plan = models.CharField(max_length=20, choices=PLANS, default="payg")
    assigned_officer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_companies")
    cr_no = models.CharField("commercial registration no.", max_length=40, blank=True)
    licence_no = models.CharField(max_length=40, blank=True)
    establishment_no = models.CharField(max_length=40, blank=True)
    tax_no = models.CharField(max_length=40, blank=True)
    chamber_no = models.CharField(max_length=40, blank=True)
    contact_name = models.CharField(max_length=160, blank=True)
    contact_name_ar = models.CharField(max_length=160, blank=True)
    contact_role = models.CharField(max_length=80, blank=True)
    contact_phone = models.CharField(max_length=24, blank=True)
    contact_email = models.EmailField(blank=True)
    address_en = models.CharField(max_length=300, blank=True)
    address_ar = models.CharField(max_length=300, blank=True)
    city = models.CharField(max_length=60, blank=True)
    since = models.DateField(default=timezone.localdate)
    is_active = models.BooleanField(default=True)
    approval_required = models.BooleanField(default=True)
    approval_threshold_minor = models.PositiveIntegerField(default=settings.APPROVAL_THRESHOLD_MINOR)
    compliance_score = models.PositiveSmallIntegerField(default=100)
    compliance_updated_at = models.DateTimeField(null=True, blank=True)
    referred_by = models.ForeignKey("partners.Partner", null=True, blank=True, on_delete=models.SET_NULL, related_name="referred_companies")
    notes = models.TextField(blank=True)
    is_demo = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "companies"

    def __str__(self) -> str:
        return self.name


class Employee(SoftDeletable, TimeStamped):
    STATUSES = [("active", "active"), ("action", "action"), ("new", "new"), ("exited", "exited")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="employees")
    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="employee_record")
    name = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160, blank=True)
    nationality = models.CharField(max_length=60, blank=True)
    job_title = models.CharField(max_length=120, blank=True)
    department = models.CharField(max_length=80, blank=True)
    qid_number = models.CharField(max_length=20, blank=True)
    passport_number = models.CharField(max_length=30, blank=True)
    health_card_number = models.CharField(max_length=30, blank=True)
    work_permit_status = models.CharField(max_length=12, default="valid", choices=[("valid", "valid"), ("expired", "expired"), ("pending", "pending"), ("none", "none")])
    visa_status = models.CharField(max_length=20, blank=True)
    phone = models.CharField(max_length=24, blank=True)
    email = models.EmailField(blank=True)
    status = models.CharField(max_length=10, choices=STATUSES, default="active")
    lifecycle_phase = models.CharField(max_length=10, choices=LIFECYCLE_PHASES, default="renew")
    joined_on = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["name"]
        indexes = [models.Index(fields=["company", "status"])]

    def __str__(self) -> str:
        return self.name


class Individual(TimeStamped):
    """A private resident using the personal app."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="individual_profile")
    name = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160, blank=True)
    qid_number = models.CharField(max_length=20, blank=True)
    nationality = models.CharField(max_length=60, blank=True)
    phone = models.CharField(max_length=24, blank=True)
    email = models.EmailField(blank=True)
    city = models.CharField(max_length=60, blank=True)
    address = models.CharField(max_length=300, blank=True)
    delivery_address = models.CharField(max_length=300, blank=True)
    assigned_officer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_individuals")
    referred_by = models.ForeignKey("partners.Partner", null=True, blank=True, on_delete=models.SET_NULL, related_name="referred_individuals")
    is_demo = models.BooleanField(default=False, db_index=True)

    def __str__(self) -> str:
        return self.name


class FamilyMember(SoftDeletable, TimeStamped):
    RELATIONS = [("spouse", "spouse"), ("child", "child"), ("parent", "parent"), ("other", "other")]
    individual = models.ForeignKey(Individual, on_delete=models.CASCADE, related_name="family")
    name = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160, blank=True)
    relation = models.CharField(max_length=10, choices=RELATIONS)
    date_of_birth = models.DateField(null=True, blank=True)
    nationality = models.CharField(max_length=60, blank=True)
    qid_number = models.CharField(max_length=20, blank=True)
    passport_number = models.CharField(max_length=30, blank=True)

    def __str__(self) -> str:
        return f"{self.name} ({self.relation})"


class AccessLink(TimeStamped):
    """Signed, expiring, revocable link: employee self-service or a document upload link."""

    EMPLOYEE, UPLOAD = "employee", "upload"
    purpose = models.CharField(max_length=12, choices=[(EMPLOYEE, EMPLOYEE), (UPLOAD, UPLOAD)])
    employee = models.ForeignKey(Employee, null=True, blank=True, on_delete=models.CASCADE, related_name="access_links")
    company = models.ForeignKey(Company, null=True, blank=True, on_delete=models.CASCADE, related_name="access_links")
    individual = models.ForeignKey(Individual, null=True, blank=True, on_delete=models.CASCADE, related_name="access_links")
    document_request = models.ForeignKey("documents.DocumentRequest", null=True, blank=True, on_delete=models.CASCADE, related_name="access_links")
    nonce = models.CharField(max_length=32)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    last_used_at = models.DateTimeField(null=True, blank=True)
    use_count = models.PositiveIntegerField(default=0)

    @property
    def usable(self) -> bool:
        return self.revoked_at is None and self.expires_at > timezone.now()


class ComplianceSnapshot(models.Model):
    """One compliance score reading per owner and day: the source of the score trend chart. Recorded when the score is refreshed and by the daily job."""

    company = models.ForeignKey(Company, null=True, blank=True, on_delete=models.CASCADE, related_name="compliance_snapshots")
    individual = models.ForeignKey(Individual, null=True, blank=True, on_delete=models.CASCADE, related_name="compliance_snapshots")
    on = models.DateField(db_index=True)
    score = models.PositiveSmallIntegerField()
    counts = models.JSONField(default=dict, blank=True)
    recorded_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["on"]
        constraints = [
            models.CheckConstraint(condition=models.Q(company__isnull=False) | models.Q(individual__isnull=False), name="snapshot_has_owner"),
            models.UniqueConstraint(fields=["company", "on"], condition=models.Q(company__isnull=False), name="uniq_snapshot_company_day"),
            models.UniqueConstraint(fields=["individual", "on"], condition=models.Q(individual__isnull=False), name="uniq_snapshot_individual_day"),
        ]
