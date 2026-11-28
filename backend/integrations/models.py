from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import TimeStamped

KINDS = [("payment", "payment"), ("whatsapp", "whatsapp"), ("sms", "sms"), ("email", "email"), ("storage", "storage"), ("ocr", "ocr")]


class IntegrationConfig(TimeStamped):
    """One external integration (kind + provider). Secrets are encrypted at rest and never returned by the API."""

    kind = models.CharField(max_length=10, choices=KINDS)
    provider = models.CharField(max_length=30)
    enabled = models.BooleanField(default=False)
    mode = models.CharField(max_length=5, default="test", choices=[("test", "test"), ("live", "live")])
    display_name_en = models.CharField(max_length=120, blank=True)
    display_name_ar = models.CharField(max_length=120, blank=True)
    public_config = models.JSONField(default=dict, blank=True)  # merchant id, sender id, host, bucket, ... (non secret)
    secrets_enc = models.TextField(blank=True)  # Fernet token of a JSON object
    health = models.CharField(max_length=8, default="unknown", choices=[(h, h) for h in ("unknown", "ok", "failing")])
    last_success_at = models.DateTimeField(null=True, blank=True)
    last_failure_at = models.DateTimeField(null=True, blank=True)
    last_error = models.CharField(max_length=300, blank=True)
    last_alert_at = models.DateTimeField(null=True, blank=True)
    # go-live checklist evidence
    test_connection_passed_at = models.DateTimeField(null=True, blank=True)
    sandbox_passed_at = models.DateTimeField(null=True, blank=True)
    webhook_registered_at = models.DateTimeField(null=True, blank=True)
    webhook_received_at = models.DateTimeField(null=True, blank=True)
    refund_checked_at = models.DateTimeField(null=True, blank=True)
    rate_limit_per_min = models.PositiveIntegerField(default=60)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        unique_together = [("kind", "provider")]
        ordering = ["kind", "provider"]

    def __str__(self) -> str:
        return f"{self.kind}:{self.provider}"


class WebhookInbox(models.Model):
    """Every webhook received, valid or not, with replay support."""

    config = models.ForeignKey(IntegrationConfig, on_delete=models.CASCADE, related_name="webhooks")
    received_at = models.DateTimeField(auto_now_add=True)
    headers = models.JSONField(default=dict)
    body = models.TextField()
    signature_valid = models.BooleanField(default=False)
    status = models.CharField(max_length=10, default="received", choices=[(s, s) for s in ("received", "processed", "failed", "duplicate", "ignored", "rejected")])
    event_id = models.CharField(max_length=160, blank=True)
    error = models.CharField(max_length=300, blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    replay_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-received_at", "-id"]


class PaymentMethodPolicy(models.Model):
    """Which payment methods a customer type may use, limits and optional card surcharge (QAR only)."""

    customer_type = models.CharField(max_length=10, unique=True, choices=[("company", "company"), ("individual", "individual")])
    methods = models.JSONField(default=list, help_text="e.g. ['wallet','bank_transfer','fawran','card']")
    min_minor = models.PositiveIntegerField(default=0)
    max_minor = models.PositiveIntegerField(null=True, blank=True)
    default_card_provider = models.CharField(max_length=30, blank=True)
    surcharge_pct = models.DecimalField(max_digits=4, decimal_places=2, default=0)
    surcharge_fixed_minor = models.PositiveIntegerField(default=0)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
