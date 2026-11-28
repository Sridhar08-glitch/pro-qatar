from __future__ import annotations

from django.db import models
from django.utils import timezone


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class SoftDeleteQuerySet(models.QuerySet):
    def alive(self):
        return self.filter(deleted_at__isnull=True)


class SoftDeletable(models.Model):
    """Soft delete: rows are hidden by default managers and purged after retention."""

    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        abstract = True

    def soft_delete(self, by=None) -> None:
        self.deleted_at = timezone.now()
        self.deleted_by = by
        self.save(update_fields=["deleted_at", "deleted_by"])


class Bilingual(models.Model):
    """Marker base. Concrete models declare ``name_en`` / ``name_ar`` style pairs."""

    class Meta:
        abstract = True


class Counter(models.Model):
    """Sequential counters (request references, invoice numbers) incremented under a row lock."""

    key = models.CharField(max_length=64, unique=True)
    value = models.PositiveBigIntegerField(default=0)

    @classmethod
    def next(cls, key: str, start: int = 0) -> int:
        from django.db import transaction

        with transaction.atomic():
            counter, _ = cls.objects.select_for_update().get_or_create(key=key, defaults={"value": start})
            counter.value += 1
            counter.save(update_fields=["value"])
            return counter.value


class DemoRecord(models.Model):
    """Registry of every row created by ``seed_demo`` so ``purge_demo`` removes exactly those rows."""

    model_label = models.CharField(max_length=80)
    object_pk = models.CharField(max_length=40)
    batch = models.CharField(max_length=40, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("model_label", "object_pk")]
        ordering = ["id"]


class BusinessProfile(models.Model):
    """Single record with the real business facts the owner must provide. Missing fields are reported, never invented."""

    legal_name_en = models.CharField(max_length=200, blank=True)
    legal_name_ar = models.CharField(max_length=200, blank=True)
    trade_name_en = models.CharField(max_length=200, blank=True)
    trade_name_ar = models.CharField(max_length=200, blank=True)
    logo = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cr_no = models.CharField(max_length=40, blank=True)
    licence_no = models.CharField(max_length=40, blank=True)
    tax_no = models.CharField(max_length=40, blank=True)
    tax_details = models.TextField(blank=True)
    address_en = models.CharField(max_length=300, blank=True)
    address_ar = models.CharField(max_length=300, blank=True)
    map_url = models.URLField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    whatsapp = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    support_email = models.EmailField(blank=True)
    support_phone = models.CharField(max_length=30, blank=True)
    opening_hours = models.JSONField(default=list, blank=True, help_text='[{"days_en","days_ar","from","to"}]')
    social_links = models.JSONField(default=dict, blank=True)
    bank_name = models.CharField(max_length=120, blank=True)
    bank_account_name = models.CharField(max_length=160, blank=True)
    bank_iban = models.CharField(max_length=40, blank=True)
    bank_reference_rules_en = models.CharField(max_length=300, blank=True)
    bank_reference_rules_ar = models.CharField(max_length=300, blank=True)
    brand_settings = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    REQUIRED = ["legal_name_en", "legal_name_ar", "trade_name_en", "trade_name_ar", "logo", "cr_no", "licence_no", "tax_no", "address_en",
                "address_ar", "map_url", "phone", "whatsapp", "email", "support_email", "opening_hours", "bank_name", "bank_account_name",
                "bank_iban", "bank_reference_rules_en", "bank_reference_rules_ar"]

    @classmethod
    def get(cls) -> "BusinessProfile":
        obj = cls.objects.first()
        return obj or cls.objects.create()

    def is_missing(self, field: str) -> bool:
        value = getattr(self, field if field != "logo" else "logo_id")
        return value in (None, "", [], {})

    def missing_fields(self) -> list[str]:
        return [f for f in self.REQUIRED if self.is_missing(f)]


class PolicyDocument(models.Model):
    """Versioned privacy policy / terms / refund policy. Publishing a new version keeps the old ones."""

    KINDS = [("privacy", "privacy"), ("terms", "terms"), ("refund", "refund")]
    kind = models.CharField(max_length=10, choices=KINDS)
    version = models.PositiveSmallIntegerField()
    title_en = models.CharField(max_length=200)
    title_ar = models.CharField(max_length=200, blank=True)
    body_en = models.TextField(blank=True)
    body_ar = models.TextField(blank=True)
    file = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    effective_from = models.DateField()
    published_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("kind", "version")]
        ordering = ["kind", "-version"]


class DemoSnapshot(models.Model):
    """What a demo load overwrote (business profile fields): purge restores a field only while it still holds the demo value."""

    key = models.CharField(max_length=60, unique=True)
    data = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
