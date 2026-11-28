from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import TimeStamped


class Partner(TimeStamped):
    TYPES = [(t, t) for t in ("accountant", "law_firm", "landlord", "other")]
    name = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200, blank=True)
    partner_type = models.CharField(max_length=12, choices=TYPES, default="other")
    code = models.SlugField(unique=True, max_length=40)
    contact_name = models.CharField(max_length=160, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=24, blank=True)
    commission_pct = models.DecimalField(max_digits=4, decimal_places=1, default=10)
    status = models.CharField(max_length=8, default="invited", choices=[(s, s) for s in ("invited", "active", "paused")])

    def __str__(self) -> str:
        return self.name


class Referral(TimeStamped):
    partner = models.ForeignKey(Partner, on_delete=models.CASCADE, related_name="referrals")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.SET_NULL, related_name="referrals")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.SET_NULL, related_name="referrals")
    lead_name = models.CharField(max_length=200, blank=True)
    lead_contact = models.CharField(max_length=160, blank=True)
    status = models.CharField(max_length=10, default="lead", choices=[(s, s) for s in ("lead", "signed_up", "converted", "lost")])
    converted_at = models.DateTimeField(null=True, blank=True)


class Commission(TimeStamped):
    partner = models.ForeignKey(Partner, on_delete=models.CASCADE, related_name="commissions")
    referral = models.ForeignKey(Referral, null=True, blank=True, on_delete=models.SET_NULL, related_name="commissions")
    invoice = models.OneToOneField("billing.Invoice", null=True, blank=True, on_delete=models.SET_NULL, related_name="commission")
    amount_minor = models.PositiveIntegerField()
    status = models.CharField(max_length=8, default="pending", choices=[(s, s) for s in ("pending", "paid", "void")])
    paid_at = models.DateTimeField(null=True, blank=True)
    paid_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")


class ContactInquiry(TimeStamped):
    """Public contact form submissions and quote requests (the website)."""

    name = models.CharField(max_length=160)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=24, blank=True)
    company_name = models.CharField(max_length=200, blank=True)
    topic = models.CharField(max_length=20, default="general")
    message = models.TextField()
    payload = models.JSONField(default=dict, blank=True)
    partner_code = models.CharField(max_length=40, blank=True)
    status = models.CharField(max_length=10, default="new", choices=[(s, s) for s in ("new", "contacted", "closed")])
    ip = models.GenericIPAddressField(null=True, blank=True)


class PartnerEvent(TimeStamped):
    """Track what staff did with a partner: invitation e-mails / reminders sent and referral link or invitation text copies."""

    INVITE, REMINDER, LINK_COPIED, TEXT_COPIED = "invite_sent", "invite_reminder", "link_copied", "text_copied"
    partner = models.ForeignKey(Partner, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=16, choices=[(k, k) for k in (INVITE, REMINDER, LINK_COPIED, TEXT_COPIED)])
    channel = models.CharField(max_length=10, blank=True)
    delivery = models.CharField(max_length=10, blank=True, help_text="sent | logged | failed for messages")
    by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
