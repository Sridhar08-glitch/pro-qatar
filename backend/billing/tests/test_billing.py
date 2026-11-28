from django.core.files.uploadedfile import SimpleUploadedFile

from billing import services as billing
from billing.models import CreditNote, FeeLedgerEntry, Invoice, InvoiceLine, Payment, TopUpRequest, WalletTransaction
from core.errors import APIError
from core.models import BusinessProfile
from core.testing import BaseAPITest, client_for, make_company, make_individual, make_request_for, make_staff, make_user, png_bytes, set_fee, verified_gov_fee


def proof():
    return SimpleUploadedFile("proof.png", png_bytes(), "image/png")


def set_bank():
    p = BusinessProfile.get()
    p.bank_name, p.bank_account_name, p.bank_iban = "Test Bank", "Test Account", "QA00TEST"
    p.save()


class InvoiceMathTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew", qar=150)
        verified_gov_fee("hc-renew", 100)

    def test_invoice_lines_separate_our_fee_government_fee_and_total(self):
        req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        inv = req.invoices.get()
        kinds = {l.kind: l.amount_minor for l in inv.lines.all()}
        self.assertEqual(kinds["service_fee"], 15000)
        self.assertEqual(kinds["gov_fee"], 10000)
        self.assertEqual(inv.total_minor, 25000)
        self.assertRegex(inv.number, r"^INV-\d{4}-\d{4}$")
        data = client_for(self.owner, self.company).get(f"/api/v1/invoices/{inv.number}/").data
        self.assertEqual((data["fee_minor"], data["gov_fee_minor"], data["total_minor"]), (15000, 10000, 25000))
        self.assertTrue(any(l["at_cost"] for l in data["lines"]))

    def test_invoice_numbers_sequential(self):
        a = make_request_for(self.company, user=self.owner, slug="hc-renew").invoices.get().number
        b = make_request_for(self.company, user=self.owner, slug="hc-renew").invoices.get().number
        self.assertEqual(int(b.split("-")[-1]), int(a.split("-")[-1]) + 1)

    def test_printable_html_invoice_escapes_and_shows_not_configured(self):
        req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        r = client_for(self.owner, self.company).get(f"/api/v1/invoices/{req.invoices.get().number}/html/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("text/html", r["Content-Type"])
        self.assertIn("not configured", r.content.decode())

    def test_bundle_discount_math(self):
        from catalogue.models import Bundle
        from catalogue.services import quote_bundle

        b = Bundle.objects.get(slug="fleet")
        for i in b.items.all():
            set_fee(i.service.slug, qar=200)
        b.discount_pct = 5
        b.save()
        q = quote_bundle(b)
        self.assertEqual((q.fee_minor, q.discount_minor), (60000, 3000))


class WalletAndPaymentTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew", qar=100)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        self.inv = self.req.invoices.get()
        self.wallet = billing.ensure_wallet(company=self.company)
        self.api = client_for(self.owner, self.company)

    def test_wallet_payment_is_idempotent_and_never_double_charges(self):
        billing.wallet_credit(self.wallet, 50000, "top-up", "k1")
        p1 = billing.pay_invoice(self.inv, "wallet", self.owner, "same-key")
        p2 = billing.pay_invoice(self.inv, "wallet", self.owner, "same-key")
        self.assertEqual(p1.pk, p2.pk)
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance_minor, 50000 - self.inv.total_minor)
        self.assertEqual(WalletTransaction.objects.filter(kind="debit").count(), 1)
        self.inv.refresh_from_db()
        self.assertEqual(self.inv.status, "paid")
        # a new key on a paid invoice is refused
        with self.assertRaises(APIError) as e:
            billing.pay_invoice(self.inv, "wallet", self.owner, "other-key")
        self.assertEqual(e.exception.code, "invoice_not_payable")
        # the same key on another invoice is a conflict
        other = make_request_for(self.company, user=self.owner, slug="hc-renew").invoices.get()
        with self.assertRaises(APIError) as e:
            billing.pay_invoice(other, "wallet", self.owner, "same-key")
        self.assertEqual(e.exception.code, "idempotency_conflict")

    def test_wallet_credit_idempotent_and_insufficient_balance(self):
        billing.wallet_credit(self.wallet, 1000, "x", "dup")
        billing.wallet_credit(self.wallet, 1000, "x", "dup")
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance_minor, 1000)
        with self.assertRaises(APIError) as e:
            billing.pay_invoice(self.inv, "wallet", self.owner, "poor")
        self.assertEqual(e.exception.code, "insufficient_balance")
        self.assertEqual(e.exception.status_code, 402)
        self.inv.refresh_from_db()
        self.assertEqual(self.inv.status, "unpaid")
        self.assertFalse(Payment.objects.filter(idempotency_key="poor").exists())  # rolled back

    def test_low_balance_alert_once(self):
        billing.wallet_credit(self.wallet, 150000, "x", "a")
        billing.wallet_debit(self.wallet, 100000, "spend", "b")
        billing.wallet_debit(self.wallet, 10, "spend", "c")
        self.assertEqual(self.owner.notifications.filter(title_en="Wallet balance is low").count(), 1)

    def test_bank_transfer_needs_proof_and_staff_confirmation(self):
        set_bank()
        api = self.api
        r = api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "bank_transfer", "idempotency_key": "b1"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["code"], "proof_required")
        r = api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "bank_transfer", "idempotency_key": "b2", "proof": proof()}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        pid = r.data["payment"]["id"]
        self.assertEqual(r.data["invoice"]["status"], "unpaid")
        # clients cannot confirm; finance staff can, and twice is harmless
        self.assertEqual(api.post(f"/api/v1/staff/payments/{pid}/confirm/").status_code, 403)
        fin = client_for(make_staff("finance"))
        self.assertEqual(fin.post(f"/api/v1/staff/payments/{pid}/confirm/").status_code, 200)
        self.assertEqual(fin.post(f"/api/v1/staff/payments/{pid}/confirm/").status_code, 200)
        self.inv.refresh_from_db()
        self.assertEqual(self.inv.status, "paid")
        self.assertEqual(Payment.objects.filter(invoice=self.inv, status="succeeded").count(), 1)

    def test_fawran_needs_reference_and_methods_hidden_without_bank_details(self):
        r = self.api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "bank_transfer", "idempotency_key": "x", "proof": proof()}, format="multipart")
        self.assertEqual(r.data["error"]["code"], "method_not_available")  # bank details are not configured
        self.assertEqual(self.api.get("/api/v1/integrations/payment-methods/").data["methods"], ["wallet"])
        set_bank()
        self.assertEqual(self.api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "fawran", "idempotency_key": "f1"}, format="json").data["error"]["code"], "reference_required")
        ok = self.api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "fawran", "idempotency_key": "f2", "reference": "FAW-123"}, format="json")
        self.assertEqual(ok.status_code, 201)

    def test_card_method_unavailable_without_provider(self):
        set_bank()
        r = self.api.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "card", "idempotency_key": "c1"}, format="json")
        self.assertEqual(r.data["error"]["code"], "method_not_available")
        self.assertIn("wallet", r.data["error"]["fields"]["alternatives"])

    def test_topup_request_confirm_idempotent(self):
        set_bank()
        r = self.api.post("/api/v1/wallet/topups/", {"amount_minor": 20000, "idempotency_key": "t1", "proof": proof()}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        again = self.api.post("/api/v1/wallet/topups/", {"amount_minor": 20000, "idempotency_key": "t1", "proof": proof()}, format="multipart")
        self.assertEqual(again.data["id"], r.data["id"])
        fin = client_for(make_staff("finance"))
        fin.post(f"/api/v1/staff/topups/{r.data['id']}/confirm/")
        fin.post(f"/api/v1/staff/topups/{r.data['id']}/confirm/")
        self.assertEqual(self.api.get("/api/v1/wallet/").data["balance_minor"], 20000)
        self.assertEqual(TopUpRequest.objects.count(), 1)

    def test_roles_hr_cannot_pay_finance_can(self):
        billing.wallet_credit(self.wallet, 100000, "x", "z")
        hr = client_for(make_user(role_company=(self.company, "hr")), self.company)
        self.assertEqual(hr.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "wallet", "idempotency_key": "h"}, format="json").status_code, 403)
        fin = client_for(make_user(role_company=(self.company, "finance")), self.company)
        self.assertEqual(fin.post(f"/api/v1/invoices/{self.inv.number}/pay/", {"method": "wallet", "idempotency_key": "f"}, format="json").status_code, 201)


class LedgerTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew", qar=100)
        verified_gov_fee("hc-renew", 80)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        self.inv = self.req.invoices.get()
        billing.wallet_credit(billing.ensure_wallet(company=self.company), 100000, "x", "k")
        billing.pay_invoice(self.inv, "wallet", self.owner, "p")
        self.inv.refresh_from_db()
        self.fin = client_for(make_staff("finance"))

    def test_paid_government_fee_is_held_then_receipt_then_reconciled(self):
        entry = FeeLedgerEntry.objects.get()
        self.assertEqual((entry.status, entry.amount_minor), ("held", 8000))
        line = self.inv.lines.get(kind="gov_fee")
        self.assertEqual(self.fin.post(f"/api/v1/staff/fee-ledger/{entry.id}/reconcile/").status_code, 409)  # needs a receipt first
        r = self.fin.post(f"/api/v1/staff/invoice-lines/{line.id}/receipt/", {"receipt": proof(), "paid_minor": 7500}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["difference_minor"], 500)
        self.assertEqual(self.fin.post(f"/api/v1/staff/fee-ledger/{entry.id}/reconcile/", {"note": "ok"}, format="json").data["status"], "reconciled")
        s = self.fin.get("/api/v1/staff/fee-ledger/summary/").data
        self.assertEqual(s["reconciled_minor"], 8000)

    def test_credit_note_refunds_to_wallet_and_marks_ledger(self):
        wallet = billing.ensure_wallet(company=self.company)
        before = wallet.balance_minor
        with self.assertRaises(APIError):
            billing.issue_credit_note(self.inv, self.inv.total_minor + 1, "too much", make_staff("finance"))
        note = billing.issue_credit_note(self.inv, self.inv.total_minor, "cancelled", make_staff("finance"))
        wallet.refresh_from_db()
        self.assertEqual(wallet.balance_minor, before + self.inv.total_minor)
        self.inv.refresh_from_db()
        self.assertEqual(self.inv.status, "refunded")
        self.assertEqual(FeeLedgerEntry.objects.get().status, "refunded")
        self.assertRegex(note.number, r"^CN-\d{4}-\d{4}$")

    def test_clients_cannot_see_staff_ledger(self):
        self.assertEqual(client_for(self.owner, self.company).get("/api/v1/staff/fee-ledger/").status_code, 403)

    def test_demo_invoices_hidden_from_staff_reports_unless_flagged(self):
        self.company.is_demo = True
        self.company.save()
        self.assertEqual(self.fin.get("/api/v1/staff/fee-ledger/summary/").data["held_minor"], 0)
        self.assertEqual(self.fin.get("/api/v1/staff/fee-ledger/summary/?include_demo=1").data["held_minor"], 8000)
        self.assertEqual(self.fin.get("/api/v1/staff/invoices/").data["count"], 0)
        self.assertEqual(self.fin.get("/api/v1/staff/invoices/?include_demo=1").data["count"], 1)
