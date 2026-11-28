from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import TimeStamped


class Notification(TimeStamped):
    """In-app notification. ``dedupe_key`` makes creation idempotent per user."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    kind = models.CharField(max_length=30, db_index=True)  # expiry | request | document | billing | update | message | system
    tone = models.CharField(max_length=6, default="info", choices=[(t, t) for t in ("ok", "info", "warn", "bad")])
    title_en = models.CharField(max_length=200)
    title_ar = models.CharField(max_length=200, blank=True)
    body_en = models.CharField(max_length=500, blank=True)
    body_ar = models.CharField(max_length=500, blank=True)
    link = models.CharField(max_length=300, blank=True)
    data = models.JSONField(default=dict, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    dedupe_key = models.CharField(max_length=160, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(fields=["user", "dedupe_key"], condition=~models.Q(dedupe_key=""), name="uniq_notification_dedupe"),
        ]


class NotificationPreference(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notification_prefs")
    in_app = models.BooleanField(default=True)
    email = models.BooleanField(default=True)
    whatsapp = models.BooleanField(default=True)
    sms = models.BooleanField(default=False)
    lead_days = models.JSONField(default=list, blank=True, help_text="subset of 90/60/30/7; empty = all")
    digest = models.BooleanField(default=True, help_text="staff daily digest")


class MessageTemplate(models.Model):
    """Bilingual templates for e-mail / WhatsApp / SMS and staff canned messages."""

    key = models.SlugField()
    channel = models.CharField(max_length=10, default="any", choices=[(c, c) for c in ("any", "email", "whatsapp", "sms")])
    subject_en = models.CharField(max_length=200, blank=True)
    subject_ar = models.CharField(max_length=200, blank=True)
    body_en = models.TextField()
    body_ar = models.TextField()
    wa_template_en = models.CharField(max_length=100, blank=True, help_text="approved WhatsApp template name (English)")
    wa_template_ar = models.CharField(max_length=100, blank=True, help_text="approved WhatsApp template name (Arabic)")

    class Meta:
        unique_together = [("key", "channel")]


class OutboundMessage(TimeStamped):
    """Log of every e-mail / WhatsApp / SMS sent or merely logged (adapter disabled)."""

    channel = models.CharField(max_length=10)
    to = models.CharField(max_length=160)
    subject = models.CharField(max_length=250, blank=True)
    body = models.TextField()
    status = models.CharField(max_length=10, choices=[(s, s) for s in ("sent", "logged", "failed")])
    provider = models.CharField(max_length=30, blank=True)
    error = models.CharField(max_length=300, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    template_key = models.CharField(max_length=60, blank=True)

    class Meta:
        ordering = ["-created_at"]


class ExpiryAlert(TimeStamped):
    """One alert per (document, expiry date, threshold): the Expiry Radar job is idempotent."""

    document = models.ForeignKey("documents.Document", on_delete=models.CASCADE, related_name="alerts")
    expiry_date = models.DateField()
    threshold = models.SmallIntegerField(help_text="90/60/30/7 or 0 for expired")

    class Meta:
        unique_together = [("document", "expiry_date", "threshold")]


class ReminderSetting(TimeStamped):
    """Reminder settings for ONE document, employee or family member (exactly one target).

    Precedence when the Expiry Radar job decides who to alert and when: document, then the person (family member or employee), then the
    account level ``NotificationPreference.lead_days``. ``enabled = False`` mutes expiry alerts for the target; an empty ``lead_days`` inherits.
    """

    document = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.CASCADE, related_name="reminder_settings")
    employee = models.ForeignKey("clients.Employee", null=True, blank=True, on_delete=models.CASCADE, related_name="reminder_settings")
    family_member = models.ForeignKey("clients.FamilyMember", null=True, blank=True, on_delete=models.CASCADE, related_name="reminder_settings")
    enabled = models.BooleanField(default=True)
    lead_days = models.JSONField(default=list, blank=True, help_text="subset of 90/60/30/7; empty = inherit")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(document__isnull=False, employee__isnull=True, family_member__isnull=True)
                           | models.Q(document__isnull=True, employee__isnull=False, family_member__isnull=True)
                           | models.Q(document__isnull=True, employee__isnull=True, family_member__isnull=False)),
                name="reminder_one_target"),
            models.UniqueConstraint(fields=["document"], condition=models.Q(document__isnull=False), name="uniq_reminder_document"),
            models.UniqueConstraint(fields=["employee"], condition=models.Q(employee__isnull=False), name="uniq_reminder_employee"),
            models.UniqueConstraint(fields=["family_member"], condition=models.Q(family_member__isnull=False), name="uniq_reminder_family"),
        ]
