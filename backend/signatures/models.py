from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q

from core.models import TimeStamped


class SignatureRequest(TimeStamped):
    """A document that a client must sign electronically inside the product (no third party), with a tamper-evident record once signed.

    ``content_sha256`` fixes the exact text that is shown to the signer. When the signer signs, ``record_sha256`` covers the content hash,
    the signer identity, the signature image checksum, the time, the IP address and the user agent; ``seal`` is a keyed HMAC of that hash,
    so editing any stored field afterwards is detected by ``verify_record``.
    """

    POA, AUTHORISATION, ENGAGEMENT, OTHER = "poa", "authorisation", "engagement", "other"
    KINDS = [(k, k) for k in (POA, AUTHORISATION, ENGAGEMENT, OTHER)]
    PENDING, SIGNED, DECLINED, CANCELLED, EXPIRED = "pending", "signed", "declined", "cancelled", "expired"
    STATUSES = [(s, s) for s in (PENDING, SIGNED, DECLINED, CANCELLED, EXPIRED)]

    ref = models.CharField(max_length=16, unique=True)
    kind = models.CharField(max_length=14, choices=KINDS)
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.PROTECT, related_name="signature_requests")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.PROTECT, related_name="signature_requests")
    title_en = models.CharField(max_length=200)
    title_ar = models.CharField(max_length=200, blank=True)
    body_en = models.TextField()
    body_ar = models.TextField(blank=True)
    valid_months = models.PositiveSmallIntegerField(null=True, blank=True, help_text="how long the signed authorisation stays valid")
    content_sha256 = models.CharField(max_length=64)
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    requested_by_staff = models.BooleanField(default=False)
    designated_signer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    expires_at = models.DateTimeField()
    status = models.CharField(max_length=10, choices=STATUSES, default=PENDING, db_index=True)

    # filled when signed
    signed_at = models.DateTimeField(null=True, blank=True)
    valid_until = models.DateField(null=True, blank=True)
    signer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    signer_role = models.CharField(max_length=20, blank=True)
    signer_name = models.CharField(max_length=160, blank=True)
    signer_id_type = models.CharField(max_length=10, blank=True)
    signer_id_number = models.CharField(max_length=30, blank=True)
    method = models.CharField(max_length=6, blank=True, choices=[("drawn", "drawn"), ("typed", "typed")])
    signature_text = models.CharField(max_length=80, blank=True)
    signature_file = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    signer_ip = models.GenericIPAddressField(null=True, blank=True)
    signer_user_agent = models.CharField(max_length=300, blank=True)
    record_sha256 = models.CharField(max_length=64, blank=True)
    seal = models.CharField(max_length=64, blank=True)

    decided_reason = models.CharField(max_length=300, blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.CheckConstraint(condition=Q(company__isnull=False) | Q(individual__isnull=False), name="signature_has_owner")]

    def __str__(self) -> str:
        return self.ref

    @property
    def owner(self):
        return self.company or self.individual
