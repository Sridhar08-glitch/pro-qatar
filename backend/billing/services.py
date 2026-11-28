"""Billing rules: invoices, payments (idempotent), wallet, government fee ledger, credit notes. All amounts are minor units (QAR x 100)."""
from __future__ import annotations

import datetime as dt

from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from core.errors import APIError, conflict
from core.models import Counter
from core.utils import today

from .models import (CreditNote, FeeLedgerEntry, Invoice, InvoiceLine, Payment, TopUpRequest, Wallet, WalletTransaction)

BANK_METHODS = {"bank_transfer"}


# ------------------------------------------------------------------------------ wallet
def ensure_wallet(company=None, individual=None) -> Wallet:
    if company is not None:
        wallet, _ = Wallet.objects.get_or_create(company=company)
    else:
        wallet, _ = Wallet.objects.get_or_create(individual=individual)
    return wallet


def _wallet_move(wallet_id: int, kind: str, amount: int, reason: str, key: str, user=None, invoice=None, topup=None) -> WalletTransaction:
    """Atomic, idempotent ledger movement. A repeated ``key`` returns the original transaction unchanged."""
    existing = WalletTransaction.objects.filter(idempotency_key=key).first()
    if existing:
        return existing
    if amount <= 0:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"amount": [_("Amount must be greater than zero.")]})
    with transaction.atomic():
        wallet = Wallet.objects.select_for_update().get(pk=wallet_id)
        if kind == "debit" and wallet.balance_minor < amount:
            raise APIError("insufficient_balance", _("The wallet balance is not enough."), 402)
        wallet.balance_minor += amount if kind == "credit" else -amount
        wallet.save(update_fields=["balance_minor", "updated_at"])
        try:
            tx = WalletTransaction.objects.create(wallet=wallet, kind=kind, amount_minor=amount, balance_after_minor=wallet.balance_minor, reason=reason[:200],
                                                  invoice=invoice, topup=topup, idempotency_key=key, created_by=user)
        except IntegrityError:  # concurrent duplicate
            return WalletTransaction.objects.get(idempotency_key=key)
    _check_low_balance(wallet)
    return tx


def wallet_credit(wallet, amount, reason, key, user=None, topup=None, invoice=None):
    tx = _wallet_move(wallet.pk, "credit", amount, reason, key, user, invoice, topup)
    Wallet.objects.filter(pk=wallet.pk, low_alert_sent_at__isnull=False, balance_minor__gte=wallet.low_balance_minor).update(low_alert_sent_at=None)
    return tx


def wallet_debit(wallet, amount, reason, key, user=None, invoice=None):
    return _wallet_move(wallet.pk, "debit", amount, reason, key, user, invoice)


def _check_low_balance(wallet: Wallet) -> None:
    wallet.refresh_from_db()
    if wallet.balance_minor < wallet.low_balance_minor and wallet.low_alert_sent_at is None:
        from notifications.services import notify_owner

        Wallet.objects.filter(pk=wallet.pk).update(low_alert_sent_at=timezone.now())
        notify_owner(company=wallet.company, individual=wallet.individual, roles=("owner", "admin", "finance"), kind="billing", tone="warn",
                     title_en="Wallet balance is low", title_ar="رصيد المحفظة منخفض",
                     body_en=f"The balance is QAR {wallet.balance_minor / 100:,.2f}. Top up to keep requests moving.",
                     body_ar=f"الرصيد الحالي {wallet.balance_minor / 100:,.2f} ريال قطري. اشحن المحفظة لمتابعة الطلبات.",
                     link="/billing", dedupe_key=f"wallet-low-{wallet.pk}-{timezone.localdate()}")


def request_topup(wallet: Wallet, amount: int, key: str, user, proof=None, note: str = "") -> TopUpRequest:
    existing = TopUpRequest.objects.filter(idempotency_key=key).first()
    if existing:
        if existing.wallet_id != wallet.id:
            raise conflict("idempotency_conflict", _("This idempotency key was used for another account."))
        return existing
    if amount <= 0:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"amount": [_("Amount must be greater than zero.")]})
    topup = TopUpRequest.objects.create(wallet=wallet, amount_minor=amount, proof=proof, reference_note=note[:200], idempotency_key=key, created_by=user)
    audit("wallet.topup_requested", actor=user, obj=topup, company=wallet.company, amount_minor=amount)
    return topup


@transaction.atomic
def confirm_topup(topup: TopUpRequest, staff, request=None) -> TopUpRequest:
    topup = TopUpRequest.objects.select_for_update().get(pk=topup.pk)
    if topup.status == "confirmed":
        return topup  # idempotent
    if topup.status != "pending":
        raise conflict("topup_closed", _("This top-up was already decided."))
    wallet_credit(topup.wallet, topup.amount_minor, "Bank transfer top-up", f"topup-{topup.pk}", staff, topup=topup)
    topup.status, topup.decided_by, topup.decided_at = "confirmed", staff, timezone.now()
    topup.save()
    audit("wallet.topup_confirmed", actor=staff, obj=topup, request=request, company=topup.wallet.company, amount_minor=topup.amount_minor)
    return topup


@transaction.atomic
def reject_topup(topup: TopUpRequest, staff, reason: str, request=None) -> TopUpRequest:
    topup = TopUpRequest.objects.select_for_update().get(pk=topup.pk)
    if topup.status != "pending":
        raise conflict("topup_closed", _("This top-up was already decided."))
    topup.status, topup.decided_by, topup.decided_at, topup.reject_reason = "rejected", staff, timezone.now(), reason[:300]
    topup.save()
    audit("wallet.topup_rejected", actor=staff, obj=topup, request=request, company=topup.wallet.company, reason=reason)
    return topup


# ------------------------------------------------------------------------------ invoices
def next_invoice_number(on: dt.date | None = None) -> str:
    year = (on or today()).year
    return f"INV-{year}-{Counter.next(f'invoice-{year}'):04d}"


def recalc(invoice: Invoice) -> Invoice:
    invoice.total_minor = sum(l.amount_minor for l in invoice.lines.all())
    invoice.save(update_fields=["total_minor", "updated_at"])
    return invoice


@transaction.atomic
def create_invoice(owner: dict, lines: list[dict], request=None, due_days: int = 7, created_by=None, status: str = Invoice.UNPAID, notes: str = "") -> Invoice:
    """``owner`` = {"company": c} or {"individual": i}; ``lines`` = dicts for InvoiceLine."""
    invoice = Invoice.objects.create(number=next_invoice_number(), request=request, status=status, issued_on=today(), due_date=today() + dt.timedelta(days=due_days),
                                     created_by=created_by, notes=notes, **owner)
    for i, line in enumerate(lines):
        qty = line.get("quantity", 1)
        unit = line["unit_minor"]
        InvoiceLine.objects.create(invoice=invoice, sort=i, quantity=qty, amount_minor=line.get("amount_minor", unit * qty), **{k: v for k, v in line.items() if k not in ("quantity", "amount_minor")})
    recalc(invoice)
    audit("invoice.created", actor=created_by, obj=invoice, company=owner.get("company"), number=invoice.number, total_minor=invoice.total_minor)
    return invoice


@transaction.atomic
def add_line(invoice: Invoice, line: dict, by) -> InvoiceLine:
    if invoice.status not in (Invoice.DRAFT, Invoice.UNPAID):
        raise conflict("invoice_closed", _("This invoice can no longer be changed."))
    obj = InvoiceLine.objects.create(invoice=invoice, sort=invoice.lines.count(), quantity=line.get("quantity", 1), amount_minor=line.get("amount_minor", line["unit_minor"] * line.get("quantity", 1)),
                                     **{k: v for k, v in line.items() if k not in ("quantity", "amount_minor")})
    recalc(invoice)
    audit("invoice.line_added", actor=by, obj=invoice, kind=obj.kind, amount_minor=obj.amount_minor)
    return obj


@transaction.atomic
def void_invoice(invoice: Invoice, by, request=None) -> Invoice:
    if invoice.status != Invoice.UNPAID and invoice.status != Invoice.DRAFT:
        raise conflict("invoice_closed", _("Only unpaid invoices can be voided; use a credit note for paid ones."))
    invoice.status = Invoice.VOID
    invoice.save(update_fields=["status", "updated_at"])
    audit("invoice.voided", actor=by, obj=invoice, request=request)
    return invoice


# ------------------------------------------------------------------------------ payments
def _wallet_for(invoice: Invoice) -> Wallet:
    return ensure_wallet(company=invoice.company) if invoice.company_id else ensure_wallet(individual=invoice.individual)


@transaction.atomic
def mark_paid(invoice: Invoice, payment: Payment | None = None, by=None) -> Invoice:
    invoice = Invoice.objects.select_for_update().get(pk=invoice.pk)
    if invoice.status == Invoice.PAID:
        return invoice
    invoice.status, invoice.paid_at, invoice.amount_paid_minor = Invoice.PAID, timezone.now(), invoice.total_minor
    invoice.save(update_fields=["status", "paid_at", "amount_paid_minor", "updated_at"])
    for line in invoice.lines.filter(kind="gov_fee"):
        FeeLedgerEntry.objects.get_or_create(invoice_line=line, defaults=dict(
            company=invoice.company, individual=invoice.individual, request=invoice.request, authority=line.authority, amount_minor=line.amount_minor))
    from notifications.services import notify_owner
    from partners.services import record_commission

    record_commission(invoice)
    notify_owner(company=invoice.company, individual=invoice.individual, roles=("owner", "admin", "finance"), kind="billing", tone="ok",
                 title_en=f"Payment received for {invoice.number}", title_ar=f"تم استلام الدفعة للفاتورة {invoice.number}",
                 link=f"/billing/{invoice.number}", dedupe_key=f"paid-{invoice.pk}")
    audit("invoice.paid", actor=by, obj=invoice, company=invoice.company, number=invoice.number, total_minor=invoice.total_minor)
    return invoice


def _customer(invoice: Invoice, user) -> dict:
    owner = invoice.company or invoice.individual
    return {"name": getattr(owner, "name", "") or getattr(user, "full_name", ""), "email": getattr(user, "email", "") or "", "phone": getattr(user, "phone", "") or ""}


def pay_invoice(invoice: Invoice, method: str, user, idempotency_key: str, proof=None, note: str = "", request=None, provider: str = "", lang: str = "en") -> Payment:
    """Create (or replay) a payment. The same ``idempotency_key`` always returns the same payment and never charges twice.

    Methods: wallet | bank_transfer (proof) | fawran (instant-transfer reference) | card (provider from the policy or ``provider``).
    A provider outage keeps the invoice unpaid, records the failed attempt, alerts staff and tells the client which other methods work.
    """
    from integrations import services as integ
    from integrations.http import IntegrationError

    if not idempotency_key:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"idempotency_key": [_("This field is required.")]})
    existing = Payment.objects.filter(idempotency_key=idempotency_key).first()
    if existing:
        if existing.invoice_id != invoice.id:
            raise conflict("idempotency_conflict", _("This idempotency key was used for another invoice."))
        return existing
    customer_type = "company" if invoice.company_id else "individual"
    options = integ.available_methods(customer_type, invoice.total_minor)
    if method not in options["methods"]:
        raise APIError("method_not_available", _("This payment method is not available."), 400, {"alternatives": options["methods"]})
    with transaction.atomic():
        invoice = Invoice.objects.select_for_update().get(pk=invoice.pk)
        if invoice.status != Invoice.UNPAID:
            raise conflict("invoice_not_payable", _("This invoice cannot be paid."))
        if invoice.total_minor <= 0:
            raise conflict("invoice_empty", _("This invoice has nothing to pay."))
        if Payment.objects.filter(invoice=invoice, status=Payment.PENDING).exclude(method="card").exists() and method != "wallet":
            raise conflict("payment_pending", _("A payment for this invoice is already waiting for confirmation."))
        provider_key = {"wallet": "wallet", "bank_transfer": "bank_transfer", "fawran": "fawran"}.get(method) or (provider or options["default_card_provider"])
        extra = integ.surcharge_minor(customer_type, invoice.total_minor) if method == "card" else 0
        payment = Payment.objects.create(invoice=invoice, method=method, provider=provider_key, amount_minor=invoice.total_minor + extra, surcharge_minor=extra,
                                         idempotency_key=idempotency_key, created_by=user, reference_note=note[:200], proof=proof)
        if method == "wallet":
            wallet_debit(_wallet_for(invoice), invoice.total_minor, f"Invoice {invoice.number}", f"pay-{payment.pk}", user, invoice)
            payment.status, payment.confirmed_at = Payment.SUCCEEDED, timezone.now()
            payment.save(update_fields=["status", "confirmed_at"])
            mark_paid(invoice, payment, user)
        elif method == "bank_transfer":
            if proof is None:
                raise APIError("proof_required", _("Upload the bank transfer proof."), 400, {"proof": [_("This field is required.")]})
        elif method == "fawran":
            if not note.strip():
                raise APIError("reference_required", _("Enter the transfer reference."), 400, {"reference": [_("This field is required.")]})
        audit("payment.created", actor=user, obj=payment, request=request, company=invoice.company, invoice=invoice.number, provider=provider_key)
    if method == "card":
        try:
            started = integ.start_card_payment(provider_key, reference=payment.idempotency_key, amount_minor=payment.amount_minor, customer=_customer(invoice, user), lang=lang)
        except IntegrationError as err:
            payment.status, payment.failure_reason = Payment.FAILED, f"{err.code}: {err.detail}"[:300]
            payment.save(update_fields=["status", "failure_reason"])
            raise APIError("payment_provider_error", str(err.message), 502, {"alternatives": [m for m in options["methods"] if m != "card"]})
        payment.provider_ref, payment.redirect_url = started["provider_ref"], started["redirect_url"]
        payment.save(update_fields=["provider_ref", "redirect_url"])
    return payment


def apply_provider_status(provider: str, provider_ref: str, payment_key: str, status: str, source: str = "webhook") -> str:
    """Apply a provider verdict to a payment, idempotently and safely out of order.

    A success is final (a later 'failed' or 'pending' event never undoes it); duplicates change nothing.
    """
    qs = Payment.objects.select_for_update().filter(provider=provider)
    with transaction.atomic():
        payment = (qs.filter(provider_ref=provider_ref).first() if provider_ref else None) or (qs.filter(idempotency_key=payment_key).first() if payment_key else None)
        if payment is None:
            return "unknown_payment"
        if not payment.provider_ref and provider_ref:
            payment.provider_ref = provider_ref
        payment.last_checked_at = timezone.now()
        if status == "paid":
            if payment.status == Payment.SUCCEEDED:
                payment.save(update_fields=["last_checked_at", "provider_ref"])
                return "duplicate"
            payment.status, payment.confirmed_at, payment.failure_reason = Payment.SUCCEEDED, timezone.now(), ""
            payment.save()
            mark_paid(payment.invoice, payment)
            audit("payment.confirmed", obj=payment, company=payment.invoice.company, invoice=payment.invoice.number, source=source)
            return "paid"
        if status == "failed" and payment.status == Payment.PENDING:
            payment.status, payment.failure_reason = Payment.FAILED, "provider reported failure"
            payment.save()
            audit("payment.failed", obj=payment, company=payment.invoice.company, invoice=payment.invoice.number, source=source)
            return "failed"
        if status == "refunded" and payment.status == Payment.SUCCEEDED:
            payment.status = Payment.REFUNDED
            payment.save()
            return "refunded"
        payment.save(update_fields=["last_checked_at", "provider_ref"])
        return "ignored"


def reconcile_pending(older_than_minutes: int = 5, limit: int = 200) -> dict:
    """Scheduled job: ask the provider about card payments still pending so a charge is never lost or duplicated."""
    from integrations import services as integ
    from integrations.http import IntegrationError

    cutoff = timezone.now() - dt.timedelta(minutes=older_than_minutes)
    out = {"checked": 0, "paid": 0, "failed": 0, "errors": 0}
    for payment in Payment.objects.filter(method="card", status=Payment.PENDING, created_at__lt=cutoff).exclude(provider_ref="")[:limit]:
        out["checked"] += 1
        try:
            status = integ.provider_status(payment.provider, payment.provider_ref)
        except IntegrationError:
            out["errors"] += 1
            continue
        result = apply_provider_status(payment.provider, payment.provider_ref, payment.idempotency_key, status, source="reconcile")
        if result in ("paid", "failed"):
            out[result] += 1
    return out


@transaction.atomic
def refund_payment(payment: Payment, amount_minor: int, reason: str, staff, request=None) -> Payment:
    """Refund a succeeded card payment through the provider when it supports it; otherwise staff must refund manually and use a credit note."""
    from integrations import services as integ
    from integrations.http import IntegrationError

    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status not in (Payment.SUCCEEDED, Payment.REFUNDED) or payment.method != "card":
        raise conflict("payment_not_refundable", _("Only paid card payments can be refunded here."))
    if amount_minor <= 0 or amount_minor + payment.refunded_minor > payment.amount_minor:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"amount": [_("The refund cannot exceed what was paid.")]})
    try:
        integ.provider_refund(payment.provider, payment.provider_ref, amount_minor, reason)
    except IntegrationError as err:
        raise APIError("refund_failed", str(err.message), 502)
    payment.refunded_minor += amount_minor
    if payment.refunded_minor >= payment.amount_minor:
        payment.status = Payment.REFUNDED
    payment.save()
    audit("payment.refunded", actor=staff, obj=payment, request=request, company=payment.invoice.company, amount_minor=amount_minor, reason=reason)
    return payment


@transaction.atomic
def confirm_payment(payment: Payment, staff, request=None) -> Payment:
    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status == Payment.SUCCEEDED:
        return payment  # idempotent
    if payment.status != Payment.PENDING:
        raise conflict("payment_closed", _("This payment was already decided."))
    payment.status, payment.confirmed_by, payment.confirmed_at = Payment.SUCCEEDED, staff, timezone.now()
    payment.save()
    mark_paid(payment.invoice, payment, staff)
    audit("payment.confirmed", actor=staff, obj=payment, request=request, company=payment.invoice.company, invoice=payment.invoice.number)
    return payment


@transaction.atomic
def reject_payment(payment: Payment, staff, reason: str, request=None) -> Payment:
    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status != Payment.PENDING:
        raise conflict("payment_closed", _("This payment was already decided."))
    payment.status, payment.failure_reason = Payment.FAILED, reason[:300]
    payment.save()
    audit("payment.rejected", actor=staff, obj=payment, request=request, company=payment.invoice.company, reason=reason)
    return payment


# ------------------------------------------------------------------------------ government fee ledger
@transaction.atomic
def attach_receipt(line: InvoiceLine, receipt, paid_minor: int, staff, authority=None, request=None) -> FeeLedgerEntry:
    """Staff uploads the government receipt: the money held is paid out to the authority."""
    if line.kind != "gov_fee":
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"line": [_("Only government fee lines take a receipt.")]})
    inv = line.invoice
    if inv.status != Invoice.PAID:
        raise conflict("invoice_unpaid", _("The client has not paid this invoice yet."))
    entry, _created = FeeLedgerEntry.objects.get_or_create(invoice_line=line, defaults=dict(
        company=inv.company, individual=inv.individual, request=inv.request, authority=line.authority, amount_minor=line.amount_minor))
    line.receipt, line.gov_paid_minor, line.gov_paid_at = receipt, paid_minor, timezone.now()
    line.save(update_fields=["receipt", "gov_paid_minor", "gov_paid_at"])
    entry.receipt, entry.paid_out_minor, entry.paid_out_at, entry.status = receipt, paid_minor, timezone.now(), FeeLedgerEntry.PAID_OUT
    if authority is not None:
        entry.authority = authority
    entry.save()
    audit("ledger.receipt_attached", actor=staff, obj=entry, request=request, company=inv.company, paid_minor=paid_minor, invoice=inv.number)
    return entry


@transaction.atomic
def reconcile(entry: FeeLedgerEntry, staff, note: str = "", request=None) -> FeeLedgerEntry:
    if entry.status == FeeLedgerEntry.RECONCILED:
        return entry
    if entry.status != FeeLedgerEntry.PAID_OUT or entry.receipt_id is None:
        raise conflict("receipt_required", _("A receipt is needed before reconciling."))
    entry.status, entry.reconciled_by, entry.reconciled_at, entry.note = FeeLedgerEntry.RECONCILED, staff, timezone.now(), note[:300]
    entry.save()
    audit("ledger.reconciled", actor=staff, obj=entry, request=request, company=entry.company, difference_minor=entry.amount_minor - entry.paid_out_minor)
    return entry


@transaction.atomic
def issue_credit_note(invoice: Invoice, amount: int, reason: str, staff, to_wallet: bool = True, request=None) -> CreditNote:
    if invoice.status not in (Invoice.PAID,):
        raise conflict("invoice_not_paid", _("Only paid invoices can be credited."))
    already = sum(c.amount_minor for c in invoice.credit_notes.all())
    if amount <= 0 or amount + already > invoice.total_minor:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"amount": [_("The credit cannot exceed what was paid.")]})
    year = today().year
    note = CreditNote.objects.create(number=f"CN-{year}-{Counter.next(f'credit-{year}'):04d}", invoice=invoice, amount_minor=amount, reason=reason[:300],
                                     refund_to_wallet=to_wallet, created_by=staff)
    if to_wallet:
        wallet_credit(_wallet_for(invoice), amount, f"Credit note {note.number}", f"credit-{note.pk}", staff, invoice=invoice)
    if amount + already >= invoice.total_minor:
        invoice.status = Invoice.REFUNDED
        invoice.save(update_fields=["status", "updated_at"])
        FeeLedgerEntry.objects.filter(invoice_line__invoice=invoice).update(status=FeeLedgerEntry.REFUNDED)
    audit("invoice.credit_note", actor=staff, obj=note, request=request, company=invoice.company, invoice=invoice.number, amount_minor=amount)
    return note
