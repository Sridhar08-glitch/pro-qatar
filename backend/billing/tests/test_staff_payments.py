from billing import services as billing
from billing.models import FeeLedgerEntry, Payment
from core.testing import BaseAPITest, client_for, make_company, make_request_for, make_staff, make_user, png_bytes, set_fee, verified_gov_fee
from django.core.files.uploadedfile import SimpleUploadedFile


class StaffRefundListTests(BaseAPITest):
    def setUp(self):
        self.company = make_company("Pays Co")
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew", qar=100)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        self.inv = self.req.invoices.get()
        self.fin = client_for(make_staff("finance"))

    def pay(self, key, method="card", status="succeeded", refunded=0):
        return Payment.objects.create(invoice=self.inv, method=method, provider="myfatoorah" if method == "card" else method, amount_minor=10000, status=status,
                                      idempotency_key=key, refunded_minor=refunded)

    def test_default_still_lists_pending_only(self):
        self.pay("a", status="pending")
        self.pay("b")
        r = self.fin.get("/api/v1/staff/payments/")
        self.assertEqual([p["status"] for p in r.data["results"]], ["pending"])

    def test_refundable_filter_lists_paid_card_payments_with_amount_left(self):
        full = self.pay("card-ok")
        self.pay("card-done", refunded=10000)
        self.pay("bank", method="bank_transfer")
        self.pay("pending", status="pending")
        r = self.fin.get("/api/v1/staff/payments/?refundable=1")
        self.assertEqual(r.status_code, 200)
        ids = [p["id"] for p in r.data["results"]]
        self.assertEqual(ids, [full.id])
        row = r.data["results"][0]
        self.assertEqual((row["refundable"], row["refundable_minor"], row["refunded_minor"], row["client"], row["invoice"]), (True, 10000, 0, "Pays Co", self.inv.number))

    def test_partially_refunded_stays_listed_with_remaining_amount(self):
        p = self.pay("partial", refunded=4000)
        row = self.fin.get("/api/v1/staff/payments/?refundable=1").data["results"][0]
        self.assertEqual((row["id"], row["refundable_minor"]), (p.id, 6000))

    def test_status_filter_and_search(self):
        self.pay("x")
        self.pay("y", status="failed")
        self.assertEqual(self.fin.get("/api/v1/staff/payments/?status=succeeded").data["count"], 1)
        self.assertEqual(self.fin.get("/api/v1/staff/payments/?status=all").data["count"], 2)
        self.assertEqual(self.fin.get(f"/api/v1/staff/payments/?status=all&q={self.inv.number}").data["count"], 2)
        self.assertEqual(self.fin.get("/api/v1/staff/payments/?status=all&q=zzz-none").data["count"], 0)

    def test_refund_endpoint_rejects_non_card_and_over_refund(self):
        bank = self.pay("bank2", method="bank_transfer")
        r = self.fin.post(f"/api/v1/staff/payments/{bank.id}/refund/", {"amount_minor": 1000, "reason": "x"}, format="json")
        self.assertEqual((r.status_code, r.data["error"]["code"]), (409, "payment_not_refundable"))
        card = self.pay("card2")
        over = self.fin.post(f"/api/v1/staff/payments/{card.id}/refund/", {"amount_minor": 20000, "reason": "x"}, format="json")
        self.assertEqual(over.status_code, 400)

    def test_clients_and_unrelated_staff_cannot_list(self):
        self.pay("c")
        self.assertEqual(client_for(self.owner, self.company).get("/api/v1/staff/payments/?refundable=1").status_code, 403)
        self.assertEqual(client_for(make_staff("officer")).get("/api/v1/staff/payments/?refundable=1").status_code, 403)
        self.assertEqual(client_for(make_staff("officer")).post("/api/v1/staff/payments/1/refund/", {}, format="json").status_code, 403)


class ReceiptDialogTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew", qar=100)
        verified_gov_fee("hc-renew", 80)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew")
        self.inv = self.req.invoices.get()
        billing.wallet_credit(billing.ensure_wallet(company=self.company), 100000, "x", "k")
        billing.pay_invoice(self.inv, "wallet", self.owner, "p")
        self.fin = client_for(make_staff("finance"))

    def test_invoice_detail_returns_line_ids_to_client_and_staff(self):
        for api in (client_for(self.owner, self.company), self.fin):
            r = api.get(f"/api/v1/invoices/{self.inv.number}/")
            self.assertEqual(r.status_code, 200, r.data)
            gov = [ln for ln in r.data["lines"] if ln["kind"] == "gov_fee"]
            self.assertEqual(len(gov), 1)
            self.assertIsInstance(gov[0]["id"], int)

    def test_receipt_flow_from_the_ids_the_api_returns(self):
        line_id = next(ln["id"] for ln in self.fin.get(f"/api/v1/invoices/{self.inv.number}/").data["lines"] if ln["kind"] == "gov_fee")
        r = self.fin.post(f"/api/v1/staff/invoice-lines/{line_id}/receipt/", {"receipt": SimpleUploadedFile("r.png", png_bytes(), "image/png"), "paid_minor": 8000}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["status"], r.data["invoice_line_id"]), ("paid_out", line_id))
        row = self.fin.get("/api/v1/staff/fee-ledger/?status=paid_out").data["results"][0]
        self.assertEqual(row["invoice_line_id"], line_id)
        self.assertTrue(FeeLedgerEntry.objects.filter(invoice_line_id=line_id, status="paid_out").exists())

    def test_ledger_rows_expose_the_line_id_while_held(self):
        row = self.fin.get("/api/v1/staff/fee-ledger/?status=held").data["results"][0]
        self.assertIsNotNone(row["invoice_line_id"])

    def test_receipt_denied_for_officer_client_and_missing_file(self):
        line = self.inv.lines.get(kind="gov_fee")
        url = f"/api/v1/staff/invoice-lines/{line.id}/receipt/"
        self.assertEqual(client_for(make_staff("officer")).post(url, {}, format="multipart").status_code, 403)
        self.assertEqual(client_for(self.owner, self.company).post(url, {}, format="multipart").status_code, 403)
        self.assertEqual(self.fin.post(url, {}, format="multipart").status_code, 400)
        self.assertEqual(self.fin.post("/api/v1/staff/invoice-lines/999999/receipt/", {}, format="multipart").status_code, 404)

    def test_staff_cannot_read_invoice_detail_without_billing_view(self):
        self.assertEqual(client_for(make_staff("officer")).get(f"/api/v1/invoices/{self.inv.number}/").status_code, 403)
        other = make_company("Other")
        stranger = make_user(role_company=(other, "owner"))
        self.assertEqual(client_for(stranger, other).get(f"/api/v1/invoices/{self.inv.number}/").status_code, 404)
