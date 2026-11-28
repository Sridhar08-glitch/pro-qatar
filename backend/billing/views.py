from __future__ import annotations

from django.db.models import F, Q, Sum
from django.http import HttpResponse
from django.utils.html import escape
from django.utils.translation import gettext as _
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from core.errors import APIError, not_found
from core.models import BusinessProfile
from core.permissions import HasPermission
from core.tenancy import get_context, scope_queryset
from core.utils import csv_response
from core.views import paginate, require
from documents.signed import signed_url
from documents.uploads import store_upload

from . import services
from .models import FeeLedgerEntry, Invoice, InvoiceLine, Payment, TopUpRequest, Wallet, WalletTransaction


def invoice_dict(inv: Invoice, detail: bool = True, staff: bool = False) -> dict:
    lines = list(inv.lines.select_related("authority", "receipt"))
    data = {"number": inv.number, "status": inv.status, "currency": inv.currency, "issued_on": inv.issued_on, "due_date": inv.due_date, "paid_at": inv.paid_at,
            "owner": {"type": "company" if inv.company_id else "individual", "name": (inv.company or inv.individual).name},
            "request": inv.request.ref if inv.request_id else None, "fee_minor": sum(l.amount_minor for l in lines if l.kind in ("service_fee", "delivery", "other")),
            "gov_fee_minor": sum(l.amount_minor for l in lines if l.kind == "gov_fee"), "discount_minor": -sum(l.amount_minor for l in lines if l.kind == "discount"),
            "total_minor": inv.total_minor}
    if detail:
        data["lines"] = [{"id": l.id, "kind": l.kind, "description": {"en": l.description_en, "ar": l.description_ar or l.description_en}, "quantity": l.quantity, "unit_minor": l.unit_minor,
                          "amount_minor": l.amount_minor, "authority": l.authority.code if l.authority_id else None, "gov_paid_minor": l.gov_paid_minor, "gov_paid_at": l.gov_paid_at,
                          "receipt_url": signed_url(l.receipt)["url"] if l.receipt_id else None, "at_cost": l.kind == "gov_fee"} for l in lines]
        data["payments"] = [{"id": p.id, "method": p.method, "provider": p.provider, "status": p.status, "amount_minor": p.amount_minor, "surcharge_minor": p.surcharge_minor,
                             "created_at": p.created_at, "redirect_url": p.redirect_url or None, "failure_reason": p.failure_reason or None} for p in inv.payments.all()]
        data["credit_notes"] = [{"number": c.number, "amount_minor": c.amount_minor, "reason": c.reason, "created_at": c.created_at} for c in inv.credit_notes.all()]
    return data


def payment_dict(p: Payment) -> dict:
    return {"id": p.id, "invoice": p.invoice.number, "method": p.method, "provider": p.provider, "status": p.status, "amount_minor": p.amount_minor, "surcharge_minor": p.surcharge_minor,
            "created_at": p.created_at, "confirmed_at": p.confirmed_at, "redirect_url": p.redirect_url or None, "reference_note": p.reference_note,
            "proof_url": signed_url(p.proof)["url"] if p.proof_id else None, "failure_reason": p.failure_reason or None}


def _invoices(request):
    return scope_queryset(Invoice.objects.select_related("company", "individual", "request"), get_context(request), "company", "individual").exclude(status="draft")


def _wallet(request) -> Wallet:
    ctx = get_context(request)
    if ctx.company:
        return services.ensure_wallet(company=ctx.company)
    if ctx.individual:
        return services.ensure_wallet(individual=ctx.individual)
    raise APIError("no_account", _("No company or individual account is active."), 403)


class InvoiceList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request):
        qs = _invoices(request)
        if request.query_params.get("status"):
            qs = qs.filter(status__in=request.query_params["status"].split(","))
        return paginate(request, list(qs), lambda i: invoice_dict(i, detail=False))


class InvoiceDetail(APIView):
    """Lines carry their ``id`` (staff use it for POST /staff/invoice-lines/{id}/receipt/); staff can read any invoice."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = ("billing.view", "staff.billing.view")

    def get(self, request, number):
        inv = _invoices(request).filter(number=number).first()
        if inv is None:
            raise not_found()
        return Response(invoice_dict(inv))


class InvoiceHtml(APIView):
    """Printable HTML invoice (use the browser's print to save a PDF)."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request, number):
        inv = _invoices(request).filter(number=number).first() if not get_context(request).is_staff else Invoice.objects.filter(number=number).first()
        if inv is None:
            raise not_found()
        ar = request.query_params.get("lang") == "ar" or (request.META.get("HTTP_ACCEPT_LANGUAGE", "").startswith("ar"))
        p = BusinessProfile.get()
        biz = (p.legal_name_ar if ar else p.legal_name_en) or (_("Business details not configured"))
        rows = "".join(
            f"<tr><td>{escape(l.description_ar if ar and l.description_ar else l.description_en)}</td><td>{l.quantity}</td><td>{l.unit_minor / 100:,.2f}</td><td>{l.amount_minor / 100:,.2f}</td></tr>"
            for l in inv.lines.all())
        owner = inv.company or inv.individual
        html = (f'<!doctype html><html lang="{"ar" if ar else "en"}" dir="{"rtl" if ar else "ltr"}"><head><meta charset="utf-8"><title>{escape(inv.number)}</title>'
                "<style>body{font-family:Arial,sans-serif;margin:32px;color:#222}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:start}"
                ".t{font-size:1.2em;font-weight:bold}.n{color:#666;font-size:.85em;margin-top:24px}</style></head><body>"
                f"<h1>{escape(biz)}</h1><p>{escape(p.address_ar if ar else p.address_en or '')}</p>"
                f"<h2>{_('Invoice')} {escape(inv.number)}</h2><p>{_('Status')}: {escape(inv.status)} | {_('Issued')}: {inv.issued_on} | {_('Due')}: {inv.due_date or ''}</p>"
                f"<p>{_('Bill to')}: {escape(owner.name)}</p>"
                f"<table><tr><th>{_('Description')}</th><th>{_('Qty')}</th><th>{_('Unit (QAR)')}</th><th>{_('Amount (QAR)')}</th></tr>{rows}</table>"
                f'<p class="t">{_("Total")}: QAR {inv.total_minor / 100:,.2f}</p>'
                f'<p class="n">{_("Government fees are charged at cost, with receipts.")}</p></body></html>')
        return HttpResponse(html, content_type="text/html; charset=utf-8")


class InvoicePay(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.pay"
    parser_classes = [JSONParser, FormParser, MultiPartParser]
    throttle_scope = "upload"

    def post(self, request, number):
        inv = _invoices(request).filter(number=number).first()
        if inv is None:
            raise not_found()
        d = request.data
        require(d, "method")
        proof = store_upload(request.FILES["proof"], uploader=request.user, purpose="proof", company=inv.company, individual=inv.individual) if "proof" in request.FILES else None
        payment = services.pay_invoice(inv, d["method"], request.user, d.get("idempotency_key") or request.headers.get("Idempotency-Key", ""), proof=proof,
                                       note=d.get("reference", d.get("note", "")), request=request, provider=d.get("provider", ""), lang=request.LANGUAGE_CODE if hasattr(request, "LANGUAGE_CODE") else "en")
        inv.refresh_from_db()
        return Response({"payment": payment_dict(payment), "invoice": invoice_dict(inv)}, status=201)


class PaymentList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request):
        ctx = get_context(request)
        qs = Payment.objects.select_related("invoice", "proof")
        qs = qs.filter(invoice__company=ctx.company) if ctx.company else qs.filter(invoice__individual=ctx.individual)
        return paginate(request, list(qs), payment_dict)


class PaymentStatus(APIView):
    """The app polls this after returning from a hosted payment page."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request, pk):
        ctx = get_context(request)
        qs = Payment.objects.select_related("invoice")
        p = (qs.filter(invoice__company=ctx.company) if ctx.company else qs.filter(invoice__individual=ctx.individual)).filter(pk=pk).first()
        if p is None:
            raise not_found()
        return Response(payment_dict(p))


class WalletView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request):
        w = _wallet(request)
        return Response({"balance_minor": w.balance_minor, "currency": "QAR", "low_balance_minor": w.low_balance_minor, "low": w.balance_minor < w.low_balance_minor})

    def patch(self, request):
        w = _wallet(request)
        if "low_balance_minor" in request.data:
            w.low_balance_minor = int(request.data["low_balance_minor"])
            w.save(update_fields=["low_balance_minor"])
        return self.get(request)


class WalletTransactions(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "billing.view"

    def get(self, request):
        w = _wallet(request)
        return paginate(request, list(w.transactions.all()), lambda t: {"id": t.id, "kind": t.kind, "amount_minor": t.amount_minor, "balance_after_minor": t.balance_after_minor,
                                                                        "reason": t.reason, "invoice": t.invoice.number if t.invoice_id else None, "at": t.created_at})


def topup_dict(t: TopUpRequest) -> dict:
    return {"id": t.id, "amount_minor": t.amount_minor, "status": t.status, "method": t.method, "reference_note": t.reference_note, "created_at": t.created_at,
            "decided_at": t.decided_at, "reject_reason": t.reject_reason or None, "proof_url": signed_url(t.proof)["url"] if t.proof_id else None}


class TopUps(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "billing.view", "post": "wallet.topup"}
    parser_classes = [JSONParser, FormParser, MultiPartParser]
    throttle_scope = "upload"

    def get(self, request):
        return Response([topup_dict(t) for t in _wallet(request).topups.all()])

    def post(self, request):
        w = _wallet(request)
        d = request.data
        require(d, "amount_minor")
        proof = store_upload(request.FILES["proof"], uploader=request.user, purpose="proof", company=w.company, individual=w.individual) if "proof" in request.FILES else None
        if proof is None:
            raise APIError("proof_required", _("Upload the bank transfer proof."), 400, {"proof": [_("This field is required.")]})
        t = services.request_topup(w, int(d["amount_minor"]), d.get("idempotency_key") or request.headers.get("Idempotency-Key", ""), request.user, proof, d.get("reference", ""))
        return Response(topup_dict(t), status=201)


# ------------------------------------------------------------------------------ staff
class StaffBilling(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.billing.view", "*": "staff.billing.manage"}


class StaffInvoices(StaffBilling):
    def get(self, request):
        qs = Invoice.objects.select_related("company", "individual", "request")
        qp = request.query_params
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        if qp.get("company"):
            qs = qs.filter(company_id=qp["company"])
        if qp.get("include_demo") not in ("1", "true"):
            qs = qs.filter(Q(company__is_demo=False) | Q(individual__is_demo=False))
        return paginate(request, list(qs), lambda i: invoice_dict(i, detail=False))

    def post(self, request):
        from clients.models import Company, Individual

        d = request.data
        company = Company.objects.filter(pk=d.get("company")).first() if d.get("company") else None
        individual = Individual.objects.filter(pk=d.get("individual")).first() if d.get("individual") else None
        if company is None and individual is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"company": [_("Choose a company or an individual.")]})
        lines = [{"kind": l.get("kind", "other"), "description_en": l["description_en"], "description_ar": l.get("description_ar", ""), "quantity": l.get("quantity", 1), "unit_minor": int(l["unit_minor"])}
                 for l in d.get("lines", [])]
        if not lines:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"lines": [_("Add at least one line.")]})
        inv = services.create_invoice({"company": company} if company else {"individual": individual}, lines, created_by=request.user, notes=d.get("notes", ""))
        return Response(invoice_dict(inv), status=201)


class StaffInvoiceAction(StaffBilling):
    def post(self, request, number, action):
        inv = Invoice.objects.filter(number=number).first()
        if inv is None:
            raise not_found()
        d = request.data
        if action == "void":
            services.void_invoice(inv, request.user, request)
        elif action == "line":
            from catalogue.models import Authority

            services.add_line(inv, {"kind": d.get("kind", "gov_fee"), "description_en": d["description_en"], "description_ar": d.get("description_ar", ""), "quantity": d.get("quantity", 1),
                                    "unit_minor": int(d["unit_minor"]), "authority": Authority.objects.filter(code=d.get("authority", "")).first()}, request.user)
        elif action == "credit-note":
            services.issue_credit_note(inv, int(d.get("amount_minor", 0)), d.get("reason", ""), request.user, bool(d.get("refund_to_wallet", True)), request)
        else:
            raise not_found()
        inv.refresh_from_db()
        return Response(invoice_dict(inv))


def staff_payment_dict(p: Payment) -> dict:
    # Only a paid card payment can be refunded through the provider; other methods use a credit note.
    refundable = max(0, p.amount_minor - p.refunded_minor) if p.status in (Payment.SUCCEEDED, Payment.REFUNDED) and p.method == "card" else 0
    return {**payment_dict(p), "client": (p.invoice.company or p.invoice.individual).name, "refunded_minor": p.refunded_minor,
            "refundable_minor": refundable, "refundable": refundable > 0}


class StaffPayments(StaffBilling):
    """``?status=pending`` (default) | ``succeeded`` | ``refunded`` | ``failed`` | ``all``; ``?refundable=1`` lists paid card payments with an amount left to refund
    (status ``succeeded`` and ``refunded_minor`` below the amount); ``?q=`` matches the invoice number or the client name."""

    def get(self, request):
        qp = request.query_params
        qs = Payment.objects.select_related("invoice__company", "invoice__individual", "proof")
        if qp.get("refundable") in ("1", "true"):
            qs = qs.filter(status=Payment.SUCCEEDED, method="card", refunded_minor__lt=F("amount_minor"))
        elif qp.get("status", "pending") != "all":
            qs = qs.filter(status__in=qp.get("status", "pending").split(","))
        if qp.get("q"):
            q = qp["q"]
            qs = qs.filter(Q(invoice__number__icontains=q) | Q(invoice__company__name__icontains=q) | Q(invoice__individual__name__icontains=q))
        return paginate(request, list(qs), staff_payment_dict)

    def post(self, request, pk, action):
        p = Payment.objects.filter(pk=pk).first()
        if p is None:
            raise not_found()
        if action == "confirm":
            services.confirm_payment(p, request.user, request)
        elif action == "reject":
            services.reject_payment(p, request.user, request.data.get("reason", ""), request)
        elif action == "refund":
            services.refund_payment(p, int(request.data.get("amount_minor", 0)), request.data.get("reason", ""), request.user, request)
        else:
            raise not_found()
        p.refresh_from_db()
        return Response(payment_dict(p))


class StaffReconcile(StaffBilling):
    def post(self, request):
        return Response(services.reconcile_pending(older_than_minutes=int(request.data.get("older_than_minutes", 0))))


class StaffTopUps(StaffBilling):
    def get(self, request):
        return paginate(request, list(TopUpRequest.objects.filter(status=request.query_params.get("status", "pending")).select_related("wallet__company", "wallet__individual")),
                        lambda t: {**topup_dict(t), "client": (t.wallet.company or t.wallet.individual).name})

    def post(self, request, pk, action):
        t = TopUpRequest.objects.filter(pk=pk).first()
        if t is None:
            raise not_found()
        if action == "confirm":
            services.confirm_topup(t, request.user, request)
        elif action == "reject":
            services.reject_topup(t, request.user, request.data.get("reason", ""), request)
        else:
            raise not_found()
        t.refresh_from_db()
        return Response(topup_dict(t))


class StaffReceipt(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.ledger.manage"
    parser_classes = [MultiPartParser, FormParser]
    throttle_scope = "upload"

    def post(self, request, pk):
        line = InvoiceLine.objects.select_related("invoice").filter(pk=pk).first()
        if line is None:
            raise not_found()
        if "receipt" not in request.FILES:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"receipt": [_("This field is required.")]})
        stored = store_upload(request.FILES["receipt"], uploader=request.user, purpose="receipt", company=line.invoice.company, individual=line.invoice.individual)
        entry = services.attach_receipt(line, stored, int(request.data.get("paid_minor", line.amount_minor)), request.user, request=request)
        return Response(ledger_dict(entry))


def ledger_dict(e: FeeLedgerEntry) -> dict:
    return {"id": e.id, "client": (e.company or e.individual).name, "request": e.request.ref if e.request_id else None, "authority": e.authority.code if e.authority_id else None,
            "amount_minor": e.amount_minor, "paid_out_minor": e.paid_out_minor, "difference_minor": e.difference_minor, "status": e.status,
            "receipt_url": signed_url(e.receipt)["url"] if e.receipt_id else None, "paid_out_at": e.paid_out_at, "reconciled_at": e.reconciled_at, "note": e.note,
            "invoice": e.invoice_line.invoice.number if e.invoice_line_id else None, "invoice_line_id": e.invoice_line_id, "created_at": e.created_at}


class StaffLedger(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.billing.view", "*": "staff.ledger.manage"}

    def get(self, request):
        qs = FeeLedgerEntry.objects.select_related("company", "individual", "request", "authority", "invoice_line__invoice", "receipt")
        qp = request.query_params
        if qp.get("status"):
            qs = qs.filter(status=qp["status"])
        if qp.get("authority"):
            qs = qs.filter(authority__code=qp["authority"])
        if qp.get("include_demo") not in ("1", "true"):
            qs = qs.filter(Q(company__is_demo=False) | Q(individual__is_demo=False))
        if qp.get("format") == "csv":
            return csv_response("fee-ledger.csv", ["id", "client", "request", "authority", "amount_qar", "paid_out_qar", "status", "invoice"],
                                [[e.id, (e.company or e.individual).name, e.request.ref if e.request_id else "", e.authority.code if e.authority_id else "", e.amount_minor / 100,
                                  e.paid_out_minor / 100, e.status, e.invoice_line.invoice.number if e.invoice_line_id else ""] for e in qs])
        return paginate(request, list(qs), ledger_dict)

    def post(self, request, pk):
        e = FeeLedgerEntry.objects.filter(pk=pk).first()
        if e is None:
            raise not_found()
        return Response(ledger_dict(services.reconcile(e, request.user, request.data.get("note", ""), request)))


class StaffLedgerSummary(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.billing.view"

    def get(self, request):
        qs = FeeLedgerEntry.objects.exclude(Q(company__is_demo=True) | Q(individual__is_demo=True)) if request.query_params.get("include_demo") not in ("1", "true") else FeeLedgerEntry.objects.all()
        by = {s: qs.filter(status=s).aggregate(n=Sum("amount_minor"))["n"] or 0 for s in ("held", "paid_out", "reconciled", "refunded")}
        return Response({"held_minor": by["held"], "paid_out_minor": by["paid_out"], "reconciled_minor": by["reconciled"], "refunded_minor": by["refunded"],
                         "no_receipt": qs.filter(status="held").count(), "currency": "QAR"})
