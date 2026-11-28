"""Catalogue: authorities, categories, document types, flows, services (versioned requirements), bundles, lifecycles."""
from __future__ import annotations

import datetime as dt

from django.conf import settings
from django.db import models

from core.models import TimeStamped


PRICE_STATUSES = [("verified", "verified"), ("indicative", "indicative"), ("to_confirm", "to_confirm")]
CONFIDENCE = [("high", "high"), ("medium", "medium"), ("low", "low"), ("unverified", "unverified")]
CONFIDENCE_RANK = {"unverified": 0, "low": 1, "medium": 2, "high": 3}


class Authority(models.Model):
    code = models.CharField(max_length=12, unique=True)
    name_en = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort", "code"]
        verbose_name_plural = "authorities"

    def __str__(self) -> str:
        return self.code


class Category(models.Model):
    slug = models.SlugField(unique=True)
    icon = models.CharField(max_length=30, blank=True)
    name_en = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort", "slug"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return self.slug


class DocumentType(models.Model):
    SCOPES = [("company", "company"), ("person", "person"), ("any", "any")]
    code = models.SlugField(unique=True)
    name_en = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200)
    scope = models.CharField(max_length=8, choices=SCOPES, default="any")
    accepted_types = models.CharField(max_length=60, default="pdf,jpg,png", help_text="comma separated: pdf,jpg,png")
    max_size_mb = models.PositiveSmallIntegerField(default=10)
    has_expiry = models.BooleanField(default=False)
    ocr_template = models.CharField(max_length=30, blank=True, help_text="qid | passport | licence | ...")
    renewal_service = models.ForeignKey("catalogue.Service", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
                                        help_text="service used by the Expiry Radar's one-click renewal")
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["code"]

    def __str__(self) -> str:
        return self.code

    @property
    def accepted_list(self) -> list[str]:
        return [t.strip().lower() for t in self.accepted_types.split(",") if t.strip()]


class Flow(models.Model):
    """A workflow: six stages with service specific wording, plus configurable transition rules."""

    key = models.SlugField(unique=True)
    name_en = models.CharField(max_length=80, blank=True)
    name_ar = models.CharField(max_length=80, blank=True)
    # rules: {"docs_required_before_stage": 3, "gov_fee_paid_before_stage": 6, "payment_before_stage": null}
    rules = models.JSONField(default=dict, blank=True)

    def __str__(self) -> str:
        return self.key


class FlowStage(models.Model):
    flow = models.ForeignKey(Flow, on_delete=models.CASCADE, related_name="stages")
    number = models.PositiveSmallIntegerField()
    label_en = models.CharField(max_length=120)
    label_ar = models.CharField(max_length=120)

    class Meta:
        ordering = ["flow", "number"]
        unique_together = [("flow", "number")]


class Service(TimeStamped):
    slug = models.SlugField(unique=True, max_length=60)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="services")
    authority = models.ForeignKey(Authority, on_delete=models.PROTECT, related_name="services")
    flow = models.ForeignKey(Flow, on_delete=models.PROTECT, related_name="services")
    co = models.BooleanField("for companies", default=True)
    pe = models.BooleanField("for individuals", default=False)
    popular = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    sort = models.PositiveSmallIntegerField(default=0)
    name_en = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200)
    description_en = models.TextField(blank=True)
    description_ar = models.TextField(blank=True)
    gov_fee_policy = models.CharField(max_length=10, default="at_cost", choices=[("at_cost", "at_cost")])
    # --- research / lifecycle (official naming and status)
    official_name_en = models.CharField(max_length=300, blank=True)
    official_name_ar = models.CharField(max_length=300, blank=True)
    lifecycle_status = models.CharField(max_length=14, default="active", choices=[(s, s) for s in ("active", "renamed", "merged", "online_only", "discontinued", "unclear")])
    merged_into = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="merged_from")
    authority_current_name = models.CharField(max_length=300, blank=True)
    status_note = models.CharField(max_length=500, blank=True)
    # --- OUR service fee is the company's own decision (never taken from research)
    fee_status = models.CharField(max_length=12, default="unset", choices=[("set", "set"), ("unset", "unset"), ("demo", "demo")])
    # --- cache of the version effective today (see catalogue.services.sync_current_version)
    fee_minor = models.PositiveIntegerField(null=True, blank=True, help_text="OUR service fee; null = not set (quote required)")
    gov_fee_estimate_minor = models.PositiveIntegerField(null=True, blank=True)
    price_status = models.CharField(max_length=10, default="to_confirm", choices=PRICE_STATUSES)
    duration_status = models.CharField(max_length=10, default="to_confirm", choices=[("research", "research"), ("to_confirm", "to_confirm")])
    days_min = models.PositiveSmallIntegerField(null=True, blank=True)
    days_max = models.PositiveSmallIntegerField(null=True, blank=True)
    current_version = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["sort", "slug"]
        indexes = [models.Index(fields=["category", "active"])]

    def __str__(self) -> str:
        return self.slug


class ServiceVersion(TimeStamped):
    """Immutable snapshot of a service's requirements, fees and durations from ``effective_from``.

    Requests record the version they were opened under; old versions remain readable.
    """

    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name="versions")
    number = models.PositiveIntegerField()
    effective_from = models.DateField()
    fee_minor = models.PositiveIntegerField(null=True, blank=True, help_text="OUR service fee; null = not set")
    fee_is_demo = models.BooleanField(default=False, help_text="showcase fee loaded by seed_demo")
    gov_fee_estimate_minor = models.PositiveIntegerField(null=True, blank=True)
    price_status = models.CharField(max_length=10, default="to_confirm", choices=PRICE_STATUSES)
    duration_status = models.CharField(max_length=10, default="to_confirm", choices=[("research", "research"), ("to_confirm", "to_confirm")])
    days_min = models.PositiveSmallIntegerField(null=True, blank=True)
    days_max = models.PositiveSmallIntegerField(null=True, blank=True)
    validity = models.CharField(max_length=200, blank=True)
    processing_official = models.CharField(max_length=300, blank=True)
    channel = models.CharField(max_length=200, blank=True)
    applicant = models.CharField(max_length=60, blank=True)
    steps = models.JSONField(default=list, blank=True)
    conditions = models.JSONField(default=list, blank=True)
    late_penalty = models.TextField(blank=True)
    confidence = models.CharField(max_length=10, default="unverified", choices=CONFIDENCE)
    confidence_reason = models.TextField(blank=True)
    needs_verification = models.JSONField(default=list, blank=True)
    last_verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    extra_steps = models.JSONField(default=list, blank=True, help_text='[{"en": "...", "ar": "..."}]')
    change_note_en = models.CharField(max_length=300, blank=True)
    change_note_ar = models.CharField(max_length=300, blank=True)
    source_update = models.ForeignKey("updates.GovernmentUpdate", null=True, blank=True, on_delete=models.SET_NULL, related_name="service_versions")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    superseded = models.BooleanField(default=False, help_text="Voided (update withdrawn/superseded); skipped when resolving versions.")

    class Meta:
        ordering = ["service", "number"]
        unique_together = [("service", "number")]

    def __str__(self) -> str:
        return f"{self.service_id} v{self.number}"

    @property
    def is_effective(self) -> bool:
        from core.utils import today

        return self.effective_from <= today() and not self.superseded


class ServiceRequirement(models.Model):
    version = models.ForeignKey(ServiceVersion, on_delete=models.CASCADE, related_name="requirements")
    document_type = models.ForeignKey(DocumentType, on_delete=models.PROTECT, related_name="requirements")
    required = models.BooleanField(default=True)
    instructions_en = models.CharField(max_length=400, blank=True)
    instructions_ar = models.CharField(max_length=400, blank=True)
    template_file = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sort = models.PositiveSmallIntegerField(default=0)
    # provenance
    name_en = models.CharField(max_length=300, blank=True, help_text="official wording when it differs from the document type")
    name_ar = models.CharField(max_length=300, blank=True)
    source = models.ForeignKey("catalogue.ServiceSource", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confidence = models.CharField(max_length=10, default="unverified", choices=CONFIDENCE)
    last_verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verification_note = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["version", "sort", "id"]
        unique_together = [("version", "document_type")]


class ServiceSource(models.Model):
    """A web page a fact was taken from (official or secondary cross-check)."""

    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name="sources")
    url = models.URLField(max_length=600)
    source_type = models.CharField(max_length=10, default="official", choices=[("official", "official"), ("secondary", "secondary")])
    title = models.CharField(max_length=400, blank=True)
    retrieved_on = models.DateField(null=True, blank=True)
    language = models.CharField(max_length=4, blank=True)
    ref_no = models.PositiveSmallIntegerField(null=True, blank=True, help_text="number used inside the research file")
    added_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["service", "ref_no", "id"]


class GovFee(models.Model):
    """One fee component of a service version: government fee (paid to the authority) or third-party fee."""

    version = models.ForeignKey(ServiceVersion, on_delete=models.CASCADE, related_name="fees")
    kind = models.CharField(max_length=6, default="gov", choices=[("gov", "gov"), ("third", "third")])
    label_en = models.CharField(max_length=300)
    label_ar = models.CharField(max_length=300, blank=True)
    amount_minor = models.PositiveIntegerField(null=True, blank=True, help_text="null = to be confirmed")
    unit = models.CharField(max_length=80, blank=True)
    conditions = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    source = models.ForeignKey(ServiceSource, null=True, blank=True, on_delete=models.SET_NULL, related_name="fees")
    confidence = models.CharField(max_length=10, default="unverified", choices=CONFIDENCE)
    included_in_estimate = models.BooleanField(default=False)
    last_verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verification_note = models.CharField(max_length=500, blank=True)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["version", "kind", "sort", "id"]


class Bundle(models.Model):
    slug = models.SlugField(unique=True)
    icon = models.CharField(max_length=30, blank=True)
    name_en = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200)
    discount_pct = models.PositiveSmallIntegerField(default=0, help_text="the company decides; 0 until set")
    days_min = models.PositiveSmallIntegerField(null=True, blank=True)
    days_max = models.PositiveSmallIntegerField(null=True, blank=True)
    active = models.BooleanField(default=True)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort", "slug"]

    def __str__(self) -> str:
        return self.slug


class BundleItem(models.Model):
    bundle = models.ForeignKey(Bundle, on_delete=models.CASCADE, related_name="items")
    service = models.ForeignKey(Service, on_delete=models.PROTECT, related_name="bundle_items")
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["bundle", "sort"]
        unique_together = [("bundle", "service")]


class LifecycleStage(models.Model):
    COMPANY, EMPLOYEE = "company", "employee"
    kind = models.CharField(max_length=10, choices=[(COMPANY, COMPANY), (EMPLOYEE, EMPLOYEE)])
    slug = models.SlugField()
    name_en = models.CharField(max_length=100)
    name_ar = models.CharField(max_length=100)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["kind", "sort"]
        unique_together = [("kind", "slug")]


class LifecycleStageService(models.Model):
    stage = models.ForeignKey(LifecycleStage, on_delete=models.CASCADE, related_name="items")
    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name="lifecycle_items")
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["stage", "sort"]
        unique_together = [("stage", "service")]


class PlatformModule(models.Model):
    slug = models.SlugField(unique=True)
    icon = models.CharField(max_length=30, blank=True)
    name_en = models.CharField(max_length=120)
    name_ar = models.CharField(max_length=120)
    text_en = models.CharField(max_length=300)
    text_ar = models.CharField(max_length=300)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort"]


def default_effective_from() -> dt.date:
    return dt.date(2020, 1, 1)
