from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q

from core.models import TimeStamped


class Invoice(TimeStamped):
    DRAFT, UNPAID, PAID, VOID, REFUNDED = "draft", "unpaid", "paid", "void", "refunded"
    STATUSES = [(s, s) for s in (DRAFT, UNPAID, PAID, VOID, REFUNDED)]

    number = models.CharField(max_length=20, unique=True)
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.PROTECT, related_name="invoices")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.PROTECT, related_name="invoices")
    request = models.ForeignKey("requests_app.Request", null=True, blank=True, on_delete=models.PROTECT, related_name="invoices")
    status = models.CharField(max_length=10, choices=STATUSES, default=UNPAID, db_index=True)
    currency = models.CharField(max_length=3, default="QAR")
    issued_on = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    total_minor = models.IntegerField(default=0)
    amount_paid_minor = models.IntegerField(default=0)
    notes = models.CharField(max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-issued_on", "-number"]
        constraints = [models.CheckConstraint(condition=Q(company__isnull=False) | Q(individual__isnull=False), name="invoice_has_owner")]

    def __str__(self) -> str:
        return self.number

    @property
    def fee_minor(self) -> int:
        return sum(l.amount_minor for l in self.lines.all() if l.kind in ("service_fee", "delivery", "other"))

    @property
    def gov_minor(self) -> int:
        return sum(l.amount_minor for l in self.lines.all() if l.kind == "gov_fee")


class InvoiceLine(models.Model):
    KINDS = [(k, k) for k in ("service_fee", "gov_fee", "discount", "delivery", "other")]
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="lines")
    kind = models.CharField(max_length=12, choices=KINDS)
    description_en = models.CharField(max_length=300)
    description_ar = models.CharField(max_length=300, blank=True)
    quantity = models.PositiveSmallIntegerField(default=1)
    unit_minor = models.IntegerField()
    amount_minor = models.IntegerField()  # negative for discounts
    request_item = models.ForeignKey("requests_app.RequestItem", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    authority = models.ForeignKey("catalogue.Authority", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # government fee lines: actual amount paid to the authority and the receipt
    gov_paid_minor = models.IntegerField(null=True, blank=True)
    gov_paid_at = models.DateTimeField(null=True, blank=True)
    receipt = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["invoice", "sort", "id"]


class Wallet(TimeStamped):
    company = models.OneToOneField("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="wallet")
    individual = models.OneToOneField("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="wallet")
    balance_minor = models.BigIntegerField(default=0)
    low_balance_minor = models.PositiveIntegerField(default=settings.LOW_WALLET_DEFAULT_MINOR)
    low_alert_sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(balance_minor__gte=0), name="wallet_non_negative")]


class WalletTransaction(models.Model):
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="transactions")
    kind = models.CharField(max_length=6, choices=[("credit", "credit"), ("debit", "debit")])
    amount_minor = models.PositiveIntegerField()
    balance_after_minor = models.BigIntegerField()
    reason = models.CharField(max_length=200)
    invoice = models.ForeignKey(Invoice, null=True, blank=True, on_delete=models.SET_NULL, related_name="wallet_transactions")
    topup = models.ForeignKey("TopUpRequest", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    idempotency_key = models.CharField(max_length=80, unique=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class Payment(TimeStamped):
    PENDING, SUCCEEDED, FAILED, REFUNDED = "pending", "succeeded", "failed", "refunded"
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="payments")
    method = models.CharField(max_length=20)  # wallet | bank_transfer | card
    provider = models.CharField(max_length=20)  # wallet | bank_transfer | myfatoorah | skipcash | paytabs | fawran
    amount_minor = models.PositiveIntegerField()
    status = models.CharField(max_length=10, default=PENDING, choices=[(s, s) for s in (PENDING, SUCCEEDED, FAILED, REFUNDED)], db_index=True)
    idempotency_key = models.CharField(max_length=80, unique=True)
    provider_ref = models.CharField(max_length=120, blank=True)
    proof = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reference_note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confirmed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    failure_reason = models.CharField(max_length=300, blank=True)
    surcharge_minor = models.PositiveIntegerField(default=0)
    redirect_url = models.URLField(max_length=1000, blank=True)
    refunded_minor = models.PositiveIntegerField(default=0)
    last_checked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class TopUpRequest(TimeStamped):
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="topups")
    amount_minor = models.PositiveIntegerField()
    method = models.CharField(max_length=20, default="bank_transfer")
    proof = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reference_note = models.CharField(max_length=200, blank=True)
    status = models.CharField(max_length=10, default="pending", choices=[(s, s) for s in ("pending", "confirmed", "rejected")])
    idempotency_key = models.CharField(max_length=80, unique=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    reject_reason = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]


class FeeLedgerEntry(TimeStamped):
    """Government fees held on behalf of clients: collected, paid to the authority (receipt), reconciled, refunded."""

    HELD, PAID_OUT, REFUNDED, RECONCILED = "held", "paid_out", "refunded", "reconciled"
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.PROTECT, related_name="fee_entries")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.PROTECT, related_name="fee_entries")
    request = models.ForeignKey("requests_app.Request", null=True, blank=True, on_delete=models.PROTECT, related_name="fee_entries")
    invoice_line = models.OneToOneField(InvoiceLine, null=True, blank=True, on_delete=models.SET_NULL, related_name="ledger_entry")
    authority = models.ForeignKey("catalogue.Authority", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    amount_minor = models.IntegerField(help_text="collected from the client")
    paid_out_minor = models.IntegerField(default=0)
    status = models.CharField(max_length=12, default=HELD, choices=[(s, s) for s in (HELD, PAID_OUT, RECONCILED, REFUNDED)], db_index=True)
    receipt = models.ForeignKey("documents.StoredFile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    paid_out_at = models.DateTimeField(null=True, blank=True)
    reconciled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reconciled_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def difference_minor(self) -> int:
        return self.amount_minor - self.paid_out_minor if self.status != self.HELD else 0


class CreditNote(TimeStamped):
    number = models.CharField(max_length=20, unique=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="credit_notes")
    amount_minor = models.PositiveIntegerField()
    reason = models.CharField(max_length=300)
    refund_to_wallet = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
