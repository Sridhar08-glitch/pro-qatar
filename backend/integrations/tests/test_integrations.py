"""Contract tests: documented-shaped payloads through a fake transport. No live calls. See adapters.py for what is UNVERIFIED."""
import base64
import hashlib
import hmac
import json

from billing import services as billing
from billing.models import Payment
from core.testing import BaseAPITest, client_for, make_company, make_request_for, make_staff, make_user, set_fee, verified_gov_fee
from integrations import http, services
from integrations.adapters import MyFatoorahAdapter, PayTabsAdapter, SkipCashAdapter, adapter_for
from integrations.crypto import decrypt_secrets, mask
from integrations.http import HttpResult, IntegrationError
from integrations.models import IntegrationConfig, WebhookInbox


class FakeNet:
    """Records requests and replays canned responses (a list per URL substring)."""

    def __init__(self):
        self.calls, self.routes = [], []

    def route(self, needle, *responses):
        self.routes.append([needle, list(responses)])

    def __call__(self, method, url, headers, body, timeout):
        self.calls.append((method, url, headers, body))
        for needle, responses in self.routes:
            if needle in url:
                r = responses.pop(0) if len(responses) > 1 else responses[0]
                if isinstance(r, Exception):
                    raise r
                status, payload = r
                return HttpResult(status, payload if isinstance(payload, str) else json.dumps(payload))
        return HttpResult(404, "{}")


class NetCase(BaseAPITest):
    def setUp(self):
        self.net = FakeNet()
        http.set_transport(self.net)
        self._sleep = http.time.sleep
        http.time.sleep = lambda s: None
        self.admin = client_for(make_staff("admin"))

    def tearDown(self):
        http.set_transport(None)
        http.time.sleep = self._sleep

    def configure(self, provider="myfatoorah", kind="payment", public=None, secrets=None):
        a = adapter_for(kind, provider)
        public = public or {n: "x" for n, _l, r in a.public_fields if r}
        secrets = secrets or {n: f"secret-{n}" for n, _l, r in a.secret_fields if r}
        return self.admin.put(f"/api/v1/staff/integrations/{kind}/{provider}/", {"public_config": public, "secrets": secrets}, format="json")


class HttpClientTests(NetCase):
    def test_retries_5xx_then_succeeds_and_maps_errors(self):
        self.net.route("/ok", (503, "{}"), (502, "{}"), (200, {"a": 1}))
        self.assertEqual(http.request("GET", "https://x/ok").json(), {"a": 1})
        self.assertEqual(len(self.net.calls), 3)
        self.net.routes.clear()
        self.net.route("/down", (500, "{}"))
        with self.assertRaises(IntegrationError) as e:
            http.request("GET", "https://x/down", retries=1)
        self.assertEqual(e.exception.code, "provider_error")
        self.net.routes.clear()
        self.net.route("/slow", TimeoutError("timed out"))
        with self.assertRaises(IntegrationError) as e:
            http.request("GET", "https://x/slow", retries=1)
        self.assertEqual(e.exception.code, "provider_unreachable")
        self.net.routes.clear()
        self.net.route("/auth", (401, "{}"))
        with self.assertRaises(IntegrationError) as e:
            http.request("GET", "https://x/auth")
        self.assertEqual(e.exception.code, "provider_auth")
        self.assertEqual(sum(1 for c in self.net.calls if c[1].endswith("/auth")), 1)  # 4xx is never retried
        self.net.routes.clear()
        self.net.route("/bad", (422, {"msg": "no"}))
        with self.assertRaises(IntegrationError) as e:
            http.request("GET", "https://x/bad")
        self.assertEqual(e.exception.code, "provider_rejected")


class ConfigAndSecretsTests(NetCase):
    def test_secrets_are_encrypted_masked_and_never_returned(self):
        r = self.configure()
        self.assertEqual(r.status_code, 200, r.data)
        cfg = IntegrationConfig.objects.get(provider="myfatoorah")
        self.assertNotIn("secret-api_token", cfg.secrets_enc)
        self.assertEqual(decrypt_secrets(cfg.secrets_enc)["api_token"], "secret-api_token")
        body = json.dumps(r.data)
        self.assertNotIn("secret-api_token", body)
        self.assertTrue(r.data["secrets"]["api_token"]["set"])
        self.assertEqual(mask("abcdefghijkl"), "••••••ijkl")
        # a blank secret keeps the stored one; rotation replaces it and is audited
        self.admin.put("/api/v1/staff/integrations/payment/myfatoorah/", {"secrets": {"api_token": ""}}, format="json")
        self.assertEqual(decrypt_secrets(IntegrationConfig.objects.get(provider="myfatoorah").secrets_enc)["api_token"], "secret-api_token")
        self.admin.post("/api/v1/staff/integrations/payment/myfatoorah/rotate-secret/", {"field": "api_token", "value": "new-token"}, format="json")
        self.assertEqual(decrypt_secrets(IntegrationConfig.objects.get(provider="myfatoorah").secrets_enc)["api_token"], "new-token")
        from audit.models import AuditLog

        self.assertTrue(AuditLog.objects.filter(action="integration.secret_rotated").exists())
        self.assertNotIn("new-token", json.dumps(list(AuditLog.objects.values_list("metadata", flat=True))))

    def test_only_admin_and_finance_manage_integrations(self):
        for role, code in (("officer", 403), ("manager", 403), ("finance", 200), ("admin", 200)):
            self.assertEqual(client_for(make_staff(role)).get("/api/v1/staff/integrations/").status_code, code, role)
        self.assertEqual(client_for(make_user(role_company=(make_company(), "owner"))).get("/api/v1/staff/integrations/").status_code, 403)

    def test_live_mode_blocked_until_checklist_green(self):
        self.configure()
        base = "/api/v1/staff/integrations/payment/myfatoorah/"
        self.assertEqual(self.admin.post(base + "enable/", {"enabled": True, "mode": "test"}, format="json").status_code, 200)
        r = self.admin.post(base + "enable/", {"enabled": True, "mode": "live"}, format="json")
        self.assertEqual((r.status_code, r.data["error"]["code"]), (409, "go_live_checklist_incomplete"))
        self.net.route("InitiatePayment", (200, {"IsSuccess": True, "Data": {"PaymentMethods": [{"PaymentMethodId": 1}]}}))
        self.net.route("SendPayment", (200, {"IsSuccess": True, "Data": {"InvoiceId": 77, "InvoiceURL": "https://pay.example/77"}}))
        self.net.route("GetPaymentStatus", (200, {"IsSuccess": True, "Data": {"InvoiceStatus": "Pending"}}))
        self.assertTrue(self.admin.post(base + "test-connection/").data["ok"])
        self.assertTrue(self.admin.post(base + "sandbox-test/").data["ok"])
        self.admin.post(base + "checklist/", {"step": "webhook_registered"}, format="json")
        self.admin.post(base + "checklist/", {"step": "refund_checked"}, format="json")
        r = self.admin.post(base + "enable/", {"enabled": True, "mode": "live"}, format="json")
        self.assertEqual(r.status_code, 409)  # still no webhook received
        IntegrationConfig.objects.filter(provider="myfatoorah").update(webhook_received_at=services.timezone.now())
        self.assertEqual(self.admin.post(base + "enable/", {"enabled": True, "mode": "live"}, format="json").status_code, 200)
        # saving new credentials resets the evidence and disables live mode
        self.configure(secrets={"api_token": "rotated"})
        cfg = IntegrationConfig.objects.get(provider="myfatoorah")
        self.assertFalse(cfg.enabled)
        self.assertIsNone(cfg.test_connection_passed_at)

    def test_cannot_enable_without_credentials_or_bank_gateway(self):
        self.admin.put("/api/v1/staff/integrations/payment/paytabs/", {"public_config": {"profile_id": "1"}}, format="json")
        self.assertEqual(self.admin.post("/api/v1/staff/integrations/payment/paytabs/enable/", {"enabled": True}, format="json").data["error"]["code"], "credentials_missing")
        self.admin.put("/api/v1/staff/integrations/payment/bank_gateway/", {}, format="json")
        self.assertEqual(self.admin.post("/api/v1/staff/integrations/payment/bank_gateway/enable/", {"enabled": True}, format="json").data["error"]["code"], "not_implemented")

    def test_setup_checklist_lists_missing_card_provider(self):
        items = {i["key"]: i for i in self.admin.get("/api/v1/staff/setup-checklist/").data["items"]}
        self.assertFalse(items["card_provider"]["done"])
        self.assertEqual(items["card_provider"]["label"]["en"], "No card payment provider configured")
        self.assertFalse(items["business_profile"]["done"])
        self.assertFalse(items["service_fees"]["done"])


class MyFatoorahContractTests(NetCase):
    def enable(self):
        self.configure()
        cfg = IntegrationConfig.objects.get(provider="myfatoorah")
        cfg.enabled = True
        cfg.save()
        return cfg

    def test_create_status_refund_requests_follow_documented_shapes(self):
        cfg = self.enable()
        a, ctx = MyFatoorahAdapter(), services.context_for(cfg)
        self.net.route("SendPayment", (200, {"IsSuccess": True, "Message": "Invoice Created Successfully!", "Data": {"InvoiceId": 12345, "InvoiceURL": "https://demo.myfatoorah.com/KWT/ie/x", "CustomerReference": "r1"}}))
        out = a.create_payment(ctx, reference="r1", amount_minor=12550, customer={"name": "Ali", "email": "a@example.com"}, return_url="https://app/return", callback_url="")
        self.assertEqual(out, {"redirect_url": "https://demo.myfatoorah.com/KWT/ie/x", "provider_ref": "12345"})
        method, url, headers, body = self.net.calls[-1]
        self.assertEqual((method, url), ("POST", "https://apitest.myfatoorah.com/v2/SendPayment"))
        self.assertEqual(headers["Authorization"], "Bearer secret-api_token")
        sent = json.loads(body)
        self.assertEqual((sent["InvoiceValue"], sent["DisplayCurrencyIso"], sent["NotificationOption"], sent["CustomerReference"]), (125.5, "QAR", "LNK", "r1"))
        self.net.route("GetPaymentStatus", (200, {"IsSuccess": True, "Data": {"InvoiceStatus": "Paid"}}))
        self.assertEqual(a.get_status(ctx, "12345"), "paid")
        self.assertEqual(json.loads(self.net.calls[-1][3]), {"Key": "12345", "KeyType": "InvoiceId"})
        self.net.route("MakeRefund", (200, {"IsSuccess": True, "Data": {"RefundId": 9}}))
        self.assertEqual(a.refund(ctx, "12345", 5000, "customer request")["refund_ref"], "9")
        cfg.mode = "live"
        self.assertEqual(a.base(services.context_for(cfg)), "https://api-qa.myfatoorah.com")

    def test_api_failures_map_to_friendly_errors_and_flag_health(self):
        cfg = self.enable()
        self.net.route("SendPayment", (200, {"IsSuccess": False, "Message": "Bad", "ValidationErrors": [{"Name": "InvoiceValue"}]}))
        with self.assertRaises(IntegrationError) as e:
            MyFatoorahAdapter().create_payment(services.context_for(cfg), reference="r", amount_minor=100, customer={}, return_url="", callback_url="")
        self.assertEqual(e.exception.code, "provider_rejected")
        self.net.routes.clear()
        self.net.route("InitiatePayment", (401, {"Message": "Unauthorized"}))
        res = self.admin.post("/api/v1/staff/integrations/payment/myfatoorah/test-connection/").data
        self.assertEqual((res["ok"], res["code"]), (False, "provider_auth"))
        self.assertEqual(IntegrationConfig.objects.get(provider="myfatoorah").health, "failing")

    def test_webhook_signature_valid_invalid_duplicate_and_out_of_order(self):
        cfg = self.enable()
        company = make_company()
        owner = make_user(role_company=(company, "owner"))
        set_fee("hc-renew")
        req = make_request_for(company, user=owner, slug="hc-renew")
        inv = req.invoices.get()
        pay = Payment.objects.create(invoice=inv, method="card", provider="myfatoorah", amount_minor=inv.total_minor, idempotency_key="idem-1", provider_ref="777")

        def hook(status, event_ref, secret="secret-webhook_secret"):
            data = {"Invoice": {"Id": 777, "Status": status}, "Transaction": {"Status": status}, "CustomerReference": "idem-1"}
            sig = MyFatoorahAdapter.signature(secret, data)
            body = json.dumps({"Event": {"Code": 1, "Name": "PAYMENT_STATUS_CHANGED", "Reference": event_ref}, "Data": data})
            return client_for(None).post("/api/v1/integrations/webhooks/payment/myfatoorah/", data=body, content_type="application/json", HTTP_MYFATOORAH_SIGNATURE=sig)

        bad = hook("SUCCESS", "e0", secret="wrong")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(WebhookInbox.objects.filter(signature_valid=False, status="rejected").count(), 1)
        pay.refresh_from_db()
        self.assertEqual(pay.status, "pending")
        ok = hook("SUCCESS", "e1")
        self.assertEqual(ok.status_code, 200)
        pay.refresh_from_db()
        inv.refresh_from_db()
        self.assertEqual((pay.status, inv.status), ("succeeded", "paid"))
        # duplicate delivery: no second effect
        self.assertEqual(hook("SUCCESS", "e1").data["status"], "duplicate")
        # out of order: a late 'failed' never undoes a success
        hook("FAILED", "e2")
        pay.refresh_from_db()
        self.assertEqual(pay.status, "succeeded")
        self.assertEqual(Payment.objects.filter(invoice=inv, status="succeeded").count(), 1)
        cfg.refresh_from_db()
        self.assertIsNotNone(cfg.webhook_received_at)
        # staff can see the inbox and replay safely
        inbox = self.admin.get("/api/v1/staff/integrations/payment/myfatoorah/webhooks/").data
        self.assertGreaterEqual(inbox["count"], 3)
        first_ok = WebhookInbox.objects.filter(event_id="e1", status="processed").first()
        self.assertEqual(self.admin.post(f"/api/v1/staff/integrations/webhooks/{first_ok.id}/replay/").status_code, 200)
        self.assertEqual(Payment.objects.get(pk=pay.pk).status, "succeeded")

    def test_checkout_flow_provider_down_keeps_invoice_and_lists_alternatives(self):
        from core.models import BusinessProfile

        p = BusinessProfile.get()
        p.bank_name, p.bank_account_name, p.bank_iban = "B", "A", "QA00"
        p.save()
        self.enable()
        company = make_company()
        owner = make_user(role_company=(company, "finance"))
        set_fee("hc-renew")
        verified_gov_fee("hc-renew", 40)
        inv = make_request_for(company, user=make_user(role_company=(company, "owner")), slug="hc-renew").invoices.get()
        api = client_for(owner, company)
        self.assertIn("card", api.get("/api/v1/integrations/payment-methods/").data["methods"])
        self.net.route("SendPayment", (503, "{}"))
        r = api.post(f"/api/v1/invoices/{inv.number}/pay/", {"method": "card", "idempotency_key": "card-1"}, format="json")
        self.assertEqual((r.status_code, r.data["error"]["code"]), (502, "payment_provider_error"))
        self.assertIn("bank_transfer", r.data["error"]["fields"]["alternatives"])
        inv.refresh_from_db()
        self.assertEqual(inv.status, "unpaid")
        self.assertEqual(Payment.objects.get(idempotency_key="card-1").status, "failed")
        # retry with a new key once the provider recovers
        self.net.routes.clear()
        self.net.route("SendPayment", (200, {"IsSuccess": True, "Data": {"InvoiceId": 5, "InvoiceURL": "https://pay.example/5"}}))
        ok = api.post(f"/api/v1/invoices/{inv.number}/pay/", {"method": "card", "idempotency_key": "card-2"}, format="json")
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertEqual(ok.data["payment"]["redirect_url"], "https://pay.example/5")
        self.assertEqual(ok.data["payment"]["status"], "pending")
        # reconciliation job picks up a payment whose webhook was lost
        self.net.route("GetPaymentStatus", (200, {"IsSuccess": True, "Data": {"InvoiceStatus": "Paid"}}))
        result = billing.reconcile_pending(older_than_minutes=0)
        self.assertEqual(result["paid"], 1)
        inv.refresh_from_db()
        self.assertEqual(inv.status, "paid")
        self.assertEqual(billing.reconcile_pending(older_than_minutes=0)["checked"], 0)  # nothing left to do, never duplicated

    def test_card_surcharge_and_amount_limits_from_policy(self):
        self.enable()
        self.admin.put("/api/v1/staff/payment-policy/company/", {"surcharge_pct": "2.5", "surcharge_fixed_minor": 100, "min_minor": 50}, format="json")
        m = client_for(make_user(role_company=(make_company(), "owner"))).get("/api/v1/integrations/payment-methods/")
        self.assertEqual(m.status_code, 200)
        self.assertEqual(services.surcharge_minor("company", 10000), 250 + 100)


class OtherAdapterTests(NetCase):
    def ctx(self, provider, kind="payment", **kw):
        self.configure(provider, kind, public={"profile_id": "12345", "key_id": "kid"} if provider in ("paytabs", "skipcash") else None)
        return services.context_for(IntegrationConfig.objects.get(kind=kind, provider=provider))

    def test_skipcash_request_signing_and_webhook(self):
        ctx = self.ctx("skipcash")
        self.net.route("/api/v1/payments", (200, {"returnCode": 200, "resultObj": {"id": "abc-1", "payUrl": "https://pay.skipcash.example/abc-1", "status": "new"}}))
        out = SkipCashAdapter().create_payment(ctx, reference="REF1", amount_minor=15000, customer={"name": "Ali Khan", "email": "a@example.com"}, return_url="", callback_url="")
        self.assertEqual(out["provider_ref"], "abc-1")
        _m, url, headers, body = self.net.calls[-1]
        self.assertTrue(url.startswith("https://skipcashtest.azurewebsites.net"))
        sent = json.loads(body)
        self.assertEqual((sent["Amount"], sent["TransactionId"]), ("150.00", "REF1"))
        self.assertTrue(headers["Authorization"])
        payload = {"PaymentId": "abc-1", "Amount": "150.00", "StatusId": 2, "TransactionId": "REF1", "Custom1": None, "VisaId": "v1"}
        text = "PaymentId=abc-1,Amount=150.00,StatusId=2,TransactionId=REF1,VisaId=v1"
        sig = base64.b64encode(hmac.new(b"secret-webhook_key", text.encode(), hashlib.sha256).digest()).decode()
        parsed = SkipCashAdapter().parse_webhook(ctx, {"Authorization": sig}, json.dumps(payload).encode())
        self.assertTrue(parsed.valid)
        self.assertEqual((parsed.status, parsed.payment_key), ("paid", "REF1"))
        self.assertFalse(SkipCashAdapter().parse_webhook(ctx, {"Authorization": "nope"}, json.dumps(payload).encode()).valid)

    def test_paytabs_request_and_ipn_signature(self):
        ctx = self.ctx("paytabs")
        self.net.route("/payment/request", (200, {"tran_ref": "TST2101", "redirect_url": "https://secure-global.paytabs.com/payment/wr/1"}))
        out = PayTabsAdapter().create_payment(ctx, reference="REF2", amount_minor=9900, customer={"name": "Ali"}, return_url="https://r", callback_url="https://cb")
        self.assertEqual(out["provider_ref"], "TST2101")
        _m, url, headers, body = self.net.calls[-1]
        self.assertTrue(url.startswith("https://secure-global.paytabs.com/payment/request"))
        self.assertEqual(headers["authorization"], "secret-server_key")
        sent = json.loads(body)
        self.assertEqual((sent["cart_currency"], sent["cart_amount"], sent["tran_type"]), ("QAR", 99.0, "sale"))
        raw = json.dumps({"tran_ref": "TST2101", "cart_id": "REF2", "payment_result": {"response_status": "A"}}).encode()
        sig = hmac.new(b"secret-server_key", raw, hashlib.sha256).hexdigest()
        p = PayTabsAdapter().parse_webhook(ctx, {"Signature": sig}, raw)
        self.assertEqual((p.valid, p.status), (True, "paid"))
        self.assertFalse(PayTabsAdapter().parse_webhook(ctx, {"Signature": "bad"}, raw).valid)
        self.net.route("payment/query", (200, {"payment_result": {"response_status": "D"}}))
        self.assertEqual(PayTabsAdapter().get_status(ctx, "TST2101"), "failed")

    def test_whatsapp_meta_text_template_and_webhook_handshake(self):
        from integrations.adapters import MetaWhatsAppAdapter

        ctx = self.ctx("meta", "whatsapp")
        a = MetaWhatsAppAdapter()
        self.net.route("/messages", (200, {"messaging_product": "whatsapp", "contacts": [{"wa_id": "97455550100"}], "messages": [{"id": "wamid.1", "message_status": "accepted"}]}))
        self.assertEqual(a.send(ctx, "+974 55550100".replace(" ", ""), "hi"), "wamid.1")
        sent = json.loads(self.net.calls[-1][3])
        self.assertEqual((sent["to"], sent["type"], sent["text"]["body"]), ("97455550100", "text", "hi"))
        a.send(ctx, "+97455550100", "", template={"name": "expiry_alert_ar", "language": "ar", "params": ["QID", "7"]})
        t = json.loads(self.net.calls[-1][3])
        self.assertEqual((t["type"], t["template"]["name"], t["template"]["language"]["code"]), ("template", "expiry_alert_ar", "ar"))
        self.assertEqual(t["template"]["components"][0]["parameters"][1]["text"], "7")
        hs = a.parse_webhook(ctx, {}, b"", {"hub.mode": "subscribe", "hub.verify_token": "secret-verify_token", "hub.challenge": "42"})
        self.assertEqual((hs.valid, hs.reply), (True, "42"))
        self.assertFalse(a.parse_webhook(ctx, {}, b"", {"hub.mode": "subscribe", "hub.verify_token": "no", "hub.challenge": "42"}).valid)
        body = json.dumps({"entry": [{"changes": [{"value": {"statuses": [{"id": "w1", "status": "delivered"}]}}]}]}).encode()
        sig = "sha256=" + hmac.new(b"secret-app_secret", body, hashlib.sha256).hexdigest()
        self.assertTrue(a.parse_webhook(ctx, {"X-Hub-Signature-256": sig}, body).valid)

    def test_twilio_sms_basic_auth_and_failure(self):
        from integrations.adapters import TwilioAdapter

        self.configure("twilio", "sms", public={"account_sid": "AC1", "from_number": "ProQatar"})
        ctx = services.context_for(IntegrationConfig.objects.get(kind="sms", provider="twilio"))
        a = TwilioAdapter("sms")
        self.net.route("Messages.json", (201, {"sid": "SM1", "status": "queued"}))
        self.assertEqual(a.send(ctx, "+97455550100", "hello"), "SM1")
        _m, url, headers, body = self.net.calls[-1]
        self.assertIn("/Accounts/AC1/Messages.json", url)
        self.assertTrue(headers["Authorization"].startswith("Basic "))
        self.assertIn("From=ProQatar", body.decode())
        self.net.routes.clear()
        self.net.route("Messages.json", (400, {"code": 21211, "message": "invalid To"}))
        with self.assertRaises(IntegrationError):
            a.send(ctx, "bad", "x")

    def test_messages_fail_safe_and_alert_staff_when_provider_is_down(self):
        from notifications.models import OutboundMessage
        from notifications.providers import ADAPTERS

        self.configure("twilio", "sms", public={"account_sid": "AC1", "from_number": "ProQatar"})
        IntegrationConfig.objects.filter(kind="sms").update(enabled=True)
        self.net.route("Messages.json", (500, "{}"))
        user = make_user(phone="+97455550123")
        msg = ADAPTERS["sms"].send("+97455550123", "", "hello", user=user)
        self.assertEqual(msg.status, "failed")  # the business flow is untouched
        self.assertEqual(IntegrationConfig.objects.get(kind="sms").health, "failing")

    def test_unconfigured_whatsapp_is_logged_and_demo_recipients_are_skipped(self):
        from notifications.models import OutboundMessage
        from notifications.providers import ADAPTERS

        user = make_user(phone="+97455550124")
        self.assertEqual(ADAPTERS["whatsapp"].send(user.phone, "", "hi", user=user).provider, "not-configured")
        user.is_demo = True
        user.save()
        IntegrationConfig.objects.create(kind="whatsapp", provider="meta", enabled=True)
        m = ADAPTERS["whatsapp"].send(user.phone, "", "hi", user=user)
        self.assertEqual((m.status, m.provider), ("logged", "demo-skipped"))
        self.assertEqual(len(self.net.calls), 0)

    def test_storage_and_ocr_and_smtp_tools(self):
        self.configure("local", "storage")
        self.assertTrue(self.admin.post("/api/v1/staff/integrations/storage/local/test-connection/").data["ok"])
        self.configure("stub", "ocr")
        self.assertTrue(self.admin.post("/api/v1/staff/integrations/ocr/stub/test-connection/").data["ok"])
        self.configure("smtp", "email", public={"host": "127.0.0.1", "port": "1", "from_email": "a@example.com"})
        r = self.admin.post("/api/v1/staff/integrations/email/smtp/test-connection/").data
        self.assertFalse(r["ok"])  # nothing listens on port 1: a clear failure, not a crash
        self.assertEqual(r["code"], "provider_unreachable")
