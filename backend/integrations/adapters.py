"""Provider adapters.

VERIFICATION STATUS (be honest): none of these adapters has been run against a live or sandbox account because the
owner's merchant accounts do not exist yet. Each one is written from the provider documentation that could be read
(documentation URLs below) and the parts that could NOT be read are marked ``UNVERIFIED`` in the docstring. They are
exercised by contract tests that feed documented-shaped payloads through a fake transport.

* MyFatoorah  https://docs.myfatoorah.com (v2 API; SendPayment fields and the Bearer token were readable; GetPaymentStatus,
  MakeRefund, InitiatePayment shapes and the webhook signature algorithm are UNVERIFIED).
* SkipCash    https://docs.skipcash.app (not reachable from the build machine): request signing and field names follow the
  published developer guide as remembered: UNVERIFIED.
* PayTabs     https://docs.paytabs.com (PT2 hosted payment page; endpoint and auth header UNVERIFIED against the page text).
* WhatsApp Cloud API  https://developers.facebook.com/docs/whatsapp/cloud-api (messages endpoint, text and template bodies and
  response fields were readable; webhook X-Hub-Signature-256 is the documented Meta scheme).
* Twilio      https://www.twilio.com/docs/messaging/api/message-resource (Basic auth, Messages.json) and X-Twilio-Signature.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import shutil
import subprocess
import uuid
from dataclasses import dataclass, field
from typing import Any

from django.utils.translation import gettext_lazy as _

from . import http
from .http import IntegrationError


@dataclass
class Ctx:
    """What an adapter needs from the stored configuration."""

    mode: str
    public: dict
    secrets: dict

    def pub(self, name: str, default: str = "") -> str:
        return str(self.public.get(name) or default)

    def sec(self, name: str) -> str:
        value = self.secrets.get(name)
        if not value:
            raise IntegrationError("credentials_missing", _("The provider credentials are not saved yet."))
        return str(value)


@dataclass
class ParsedWebhook:
    valid: bool
    event_id: str = ""
    provider_ref: str = ""
    payment_key: str = ""
    status: str = ""  # paid | failed | pending | refunded | ignored
    raw: dict = field(default_factory=dict)
    reply: Any = None  # e.g. the challenge for webhook verification handshakes


class Adapter:
    kind = ""
    provider = ""
    label_en = ""
    label_ar = ""
    doc_url = ""
    public_fields: list[tuple[str, str, bool]] = []  # (name, label, required)
    secret_fields: list[tuple[str, str, bool]] = []
    supports_webhooks = False
    supports_refund = False
    live_requires = ("credentials", "test_connection", "sandbox")  # see integrations.services.checklist

    def test_connection(self, ctx: Ctx) -> str:
        raise NotImplementedError

    def describe(self) -> dict:
        return {"kind": self.kind, "provider": self.provider, "label": {"en": self.label_en, "ar": self.label_ar}, "doc_url": self.doc_url,
                "public_fields": [{"name": n, "label": l, "required": r} for n, l, r in self.public_fields],
                "secret_fields": [{"name": n, "label": l, "required": r} for n, l, r in self.secret_fields],
                "supports_webhooks": self.supports_webhooks, "supports_refund": self.supports_refund}


def _amount(minor: int) -> str:
    return f"{minor / 100:.2f}"


# ================================================================================ payments
class PaymentAdapter(Adapter):
    kind = "payment"
    supports_webhooks = True

    def create_payment(self, ctx: Ctx, *, reference: str, amount_minor: int, customer: dict, return_url: str, callback_url: str, lang: str = "en") -> dict:
        raise NotImplementedError

    def get_status(self, ctx: Ctx, provider_ref: str) -> str:
        raise NotImplementedError

    def refund(self, ctx: Ctx, provider_ref: str, amount_minor: int, reason: str) -> dict:
        raise IntegrationError("refund_unsupported", _("This provider does not support refunds through the API; refund manually."))

    def parse_webhook(self, ctx: Ctx, headers: dict, body: bytes, query: dict | None = None) -> ParsedWebhook:
        raise NotImplementedError

    def sandbox_test(self, ctx: Ctx, **kw) -> dict:
        ref = f"SANDBOX-{uuid.uuid4().hex[:10]}"
        created = self.create_payment(ctx, reference=ref, amount_minor=100, customer={"name": "Sandbox Test", "email": "sandbox@example.com", "phone": ""},
                                      return_url=kw.get("return_url", ""), callback_url=kw.get("callback_url", ""))
        status = self.get_status(ctx, created["provider_ref"])
        return {"reference": ref, "redirect_url": created["redirect_url"], "status": status, "provider_ref": created["provider_ref"]}


class MyFatoorahAdapter(PaymentAdapter):
    """MyFatoorah v2. Test: https://apitest.myfatoorah.com  Live (Qatar): https://api-qa.myfatoorah.com  (docs.myfatoorah.com)."""

    provider = "myfatoorah"
    label_en, label_ar = "MyFatoorah", "ماي فاتورة"
    doc_url = "https://docs.myfatoorah.com/"
    public_fields = [("country", "Country (QA)", False)]
    secret_fields = [("api_token", "API token key", True), ("webhook_secret", "Webhook secret key", True)]
    supports_refund = True

    def base(self, ctx: Ctx) -> str:
        return "https://api-qa.myfatoorah.com" if ctx.mode == "live" else "https://apitest.myfatoorah.com"

    def _call(self, ctx: Ctx, path: str, body: dict) -> dict:
        res = http.request("POST", self.base(ctx) + path, headers={"Authorization": f"Bearer {ctx.sec('api_token')}", "Accept": "application/json"}, json_body=body)
        data = res.json()
        if data.get("IsSuccess") is False:
            raise IntegrationError("provider_rejected", _("The provider rejected the request."), res.status, str(data.get("Message") or data.get("ValidationErrors"))[:300])
        return data

    def test_connection(self, ctx: Ctx) -> str:
        data = self._call(ctx, "/v2/InitiatePayment", {"InvoiceAmount": 1, "CurrencyIso": "QAR"})
        return f"{len((data.get('Data') or {}).get('PaymentMethods') or [])} payment methods available"

    def create_payment(self, ctx, *, reference, amount_minor, customer, return_url, callback_url, lang="en"):
        data = self._call(ctx, "/v2/SendPayment", {
            "NotificationOption": "LNK", "CustomerName": customer.get("name") or "Customer", "InvoiceValue": float(_amount(amount_minor)),
            "DisplayCurrencyIso": "QAR", "CallBackUrl": return_url, "ErrorUrl": return_url, "CustomerReference": reference,
            "CustomerEmail": customer.get("email") or None, "Language": "AR" if lang == "ar" else "EN"})
        d = data.get("Data") or {}
        if not d.get("InvoiceURL"):
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), detail=json.dumps(data)[:200])
        return {"redirect_url": d["InvoiceURL"], "provider_ref": str(d.get("InvoiceId"))}

    def get_status(self, ctx, provider_ref):
        d = self._call(ctx, "/v2/GetPaymentStatus", {"Key": provider_ref, "KeyType": "InvoiceId"}).get("Data") or {}
        status = str(d.get("InvoiceStatus", "")).lower()
        return {"paid": "paid", "pending": "pending", "inprogress": "pending"}.get(status, "failed" if status else "pending")

    def refund(self, ctx, provider_ref, amount_minor, reason):
        d = self._call(ctx, "/v2/MakeRefund", {"KeyType": "InvoiceId", "Key": provider_ref, "RefundChargeOnCustomer": False,
                                               "ServiceChargeOnCustomer": False, "Amount": float(_amount(amount_minor)), "Comment": reason[:200]}).get("Data") or {}
        return {"refund_ref": str(d.get("RefundId") or d.get("RefundReference") or "")}

    @staticmethod
    def signature(secret: str, data: dict) -> str:
        """UNVERIFIED scheme: flatten Data to dotted keys, sort case-insensitively, join key=value with commas, HMAC-SHA256, base64."""
        flat: dict[str, str] = {}

        def walk(prefix: str, value: Any) -> None:
            if isinstance(value, dict):
                for k, v in value.items():
                    walk(f"{prefix}.{k}" if prefix else k, v)
            else:
                flat[prefix] = "" if value is None else str(value)

        walk("", data)
        text = ",".join(f"{k}={flat[k]}" for k in sorted(flat, key=str.lower))
        return base64.b64encode(hmac.new(secret.encode(), text.encode(), hashlib.sha256).digest()).decode()

    def parse_webhook(self, ctx, headers, body, query=None):
        payload = json.loads(body.decode() or "{}")
        given = {k.lower(): v for k, v in headers.items()}.get("myfatoorah-signature", "")
        valid = bool(given) and hmac.compare_digest(self.signature(ctx.sec("webhook_secret"), payload.get("Data") or {}), given)
        data, event = payload.get("Data") or {}, payload.get("Event") or {}
        invoice = data.get("Invoice") or {}
        txn = data.get("Transaction") or {}
        raw_status = str(txn.get("Status") or invoice.get("Status") or "").lower()
        status = "paid" if raw_status in ("succss", "success", "paid") else ("failed" if raw_status in ("failed", "canceled", "expired") else "pending")
        return ParsedWebhook(valid, str(event.get("Reference") or hashlib.sha256(body).hexdigest()), str(invoice.get("Id") or ""),
                             str(data.get("CustomerReference") or (data.get("Invoice") or {}).get("Reference") or ""), status, payload)


class SkipCashAdapter(PaymentAdapter):
    """SkipCash (Qatar). Sandbox https://skipcashtest.azurewebsites.net, live https://api.skipcash.app. UNVERIFIED against live docs."""

    provider = "skipcash"
    label_en, label_ar = "SkipCash", "سكيب كاش"
    doc_url = "https://docs.skipcash.app/"
    public_fields = [("key_id", "Key ID", True), ("merchant_id", "Merchant ID", False), ("return_url", "Return URL (optional override)", False)]
    secret_fields = [("key_secret", "Key secret", True), ("webhook_key", "Webhook key", True)]

    def base(self, ctx):
        return "https://api.skipcash.app" if ctx.mode == "live" else "https://skipcashtest.azurewebsites.net"

    @staticmethod
    def sign(secret: str, pairs: list[tuple[str, str]]) -> str:
        text = ",".join(f"{k}={v}" for k, v in pairs if v not in (None, ""))
        return base64.b64encode(hmac.new(secret.encode(), text.encode(), hashlib.sha256).digest()).decode()

    def test_connection(self, ctx):
        ctx.sec("key_secret")
        res = http.request("GET", f"{self.base(ctx)}/api/v1/payments/{uuid.uuid4()}", headers={"Authorization": ctx.pub("key_id")}, retries=1) if ctx.pub("key_id") else None
        if res is None:
            raise IntegrationError("credentials_missing", _("The provider credentials are not saved yet."))
        return "credentials accepted"

    def create_payment(self, ctx, *, reference, amount_minor, customer, return_url, callback_url, lang="en"):
        first, _sp, last = (customer.get("name") or "Customer").partition(" ")
        body = {"Uid": str(uuid.uuid4()), "KeyId": ctx.pub("key_id"), "Amount": _amount(amount_minor), "FirstName": first, "LastName": last or first,
                "Phone": customer.get("phone") or "", "Email": customer.get("email") or "", "TransactionId": reference}
        order = ["Uid", "KeyId", "Amount", "FirstName", "LastName", "Phone", "Email", "TransactionId"]
        auth = self.sign(ctx.sec("key_secret"), [(k, body[k]) for k in order])
        res = http.request("POST", self.base(ctx) + "/api/v1/payments", headers={"Authorization": auth}, json_body=body)
        obj = (res.json().get("resultObj") or {})
        if not obj.get("payUrl"):
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), detail=res.text[:200])
        return {"redirect_url": obj["payUrl"], "provider_ref": str(obj.get("id"))}

    def get_status(self, ctx, provider_ref):
        res = http.request("GET", f"{self.base(ctx)}/api/v1/payments/{provider_ref}", headers={"Authorization": ctx.pub("key_id")})
        sid = (res.json().get("resultObj") or {}).get("statusId")
        return {2: "paid", 3: "failed", 4: "failed", 5: "failed", 6: "refunded"}.get(sid, "pending")

    def parse_webhook(self, ctx, headers, body, query=None):
        p = json.loads(body.decode() or "{}")
        pairs = [("PaymentId", p.get("PaymentId")), ("Amount", p.get("Amount")), ("StatusId", p.get("StatusId")), ("TransactionId", p.get("TransactionId")),
                 ("Custom1", p.get("Custom1")), ("VisaId", p.get("VisaId"))]
        given = {k.lower(): v for k, v in headers.items()}.get("authorization", "")
        expected = self.sign(ctx.sec("webhook_key"), [(k, str(v)) for k, v in pairs if v not in (None, "")])
        status = {2: "paid", 3: "failed", 4: "failed", 5: "failed", 6: "refunded"}.get(int(p.get("StatusId", -1)) if str(p.get("StatusId", "")).lstrip("-").isdigit() else -1, "pending")
        return ParsedWebhook(bool(given) and hmac.compare_digest(expected, given), f"{p.get('PaymentId')}:{p.get('StatusId')}", str(p.get("PaymentId") or ""),
                             str(p.get("TransactionId") or ""), status, p)


class PayTabsAdapter(PaymentAdapter):
    """PayTabs PT2 hosted payment page. Host by region (Qatar merchants normally use GLOBAL). UNVERIFIED against live docs."""

    provider = "paytabs"
    label_en, label_ar = "PayTabs", "باي تابس"
    doc_url = "https://docs.paytabs.com/"
    public_fields = [("profile_id", "Profile ID", True), ("region", "Region (GLOBAL, ARE, SAU, OMN, JOR, EGY)", False)]
    secret_fields = [("server_key", "Server key", True)]
    supports_refund = True
    HOSTS = {"GLOBAL": "secure-global.paytabs.com", "ARE": "secure.paytabs.com", "SAU": "secure.paytabs.sa", "OMN": "secure-oman.paytabs.com",
             "JOR": "secure-jordan.paytabs.com", "EGY": "secure-egypt.paytabs.com"}

    def base(self, ctx):
        return "https://" + self.HOSTS.get(ctx.pub("region", "GLOBAL").upper(), self.HOSTS["GLOBAL"])

    def _post(self, ctx, path, body):
        return http.request("POST", self.base(ctx) + path, headers={"authorization": ctx.sec("server_key")}, json_body=body).json()

    def test_connection(self, ctx):
        self._post(ctx, "/payment/query", {"profile_id": int(ctx.pub("profile_id") or 0), "tran_ref": "TST000000000000"})
        return "credentials accepted"

    def create_payment(self, ctx, *, reference, amount_minor, customer, return_url, callback_url, lang="en"):
        d = self._post(ctx, "/payment/request", {
            "profile_id": int(ctx.pub("profile_id")), "tran_type": "sale", "tran_class": "ecom", "cart_id": reference, "cart_description": f"ProQatar {reference}",
            "cart_currency": "QAR", "cart_amount": float(_amount(amount_minor)), "callback": callback_url, "return": return_url, "hide_shipping": True,
            "customer_details": {"name": customer.get("name") or "Customer", "email": customer.get("email") or "", "phone": customer.get("phone") or "",
                                 "street1": "Doha", "city": "Doha", "state": "Doha", "country": "QA", "ip": customer.get("ip") or "0.0.0.0"}})
        if not d.get("redirect_url"):
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), detail=json.dumps(d)[:200])
        return {"redirect_url": d["redirect_url"], "provider_ref": str(d.get("tran_ref"))}

    def get_status(self, ctx, provider_ref):
        d = self._post(ctx, "/payment/query", {"profile_id": int(ctx.pub("profile_id")), "tran_ref": provider_ref})
        code = (d.get("payment_result") or {}).get("response_status", "")
        return {"A": "paid", "H": "pending", "P": "pending"}.get(code, "failed" if code else "pending")

    def refund(self, ctx, provider_ref, amount_minor, reason):
        d = self._post(ctx, "/payment/request", {"profile_id": int(ctx.pub("profile_id")), "tran_type": "refund", "tran_class": "ecom", "cart_id": f"RF-{provider_ref}",
                                                  "cart_currency": "QAR", "cart_amount": float(_amount(amount_minor)), "cart_description": reason[:100], "tran_ref": provider_ref})
        return {"refund_ref": str(d.get("tran_ref") or "")}

    def parse_webhook(self, ctx, headers, body, query=None):
        p = json.loads(body.decode() or "{}")
        given = {k.lower(): v for k, v in headers.items()}.get("signature", "")
        expected = hmac.new(ctx.sec("server_key").encode(), body, hashlib.sha256).hexdigest()
        code = (p.get("payment_result") or {}).get("response_status", "")
        status = {"A": "paid", "H": "pending", "P": "pending"}.get(code, "failed" if code else "pending")
        return ParsedWebhook(bool(given) and hmac.compare_digest(expected, given), f"{p.get('tran_ref')}:{code}", str(p.get("tran_ref") or ""), str(p.get("cart_id") or ""), status, p)


class BankGatewayAdapter(PaymentAdapter):
    """Extension point for bank hosted-checkout gateways (Mastercard Gateway / QPAY style). Not implemented: it cannot be enabled."""

    provider = "bank_gateway"
    label_en, label_ar = "Bank gateway (extension point)", "بوابة البنك (نقطة توسعة)"
    doc_url = "https://na-gateway.mastercard.com/api/documentation/"
    supports_webhooks = False

    def test_connection(self, ctx):
        raise IntegrationError("not_implemented", _("This integration is documented as an extension point and is not implemented yet."))

    create_payment = get_status = parse_webhook = lambda self, *a, **k: self.test_connection(None)  # noqa: E731


# ================================================================================ messaging
class MessagingAdapter(Adapter):
    def send(self, ctx: Ctx, to: str, body: str, *, template: dict | None = None, lang: str = "en") -> str:
        raise NotImplementedError

    def sandbox_test(self, ctx: Ctx, *, to: str = "", **kw) -> dict:
        if not to:
            raise IntegrationError("recipient_required", _("Enter the number or address to send the test message to."))
        ref = self.send(ctx, to, "ProQatar test message. If you can read this, the integration works.")
        return {"to": to, "message_ref": ref}


class MetaWhatsAppAdapter(MessagingAdapter):
    """WhatsApp Business Cloud API (Meta). POST /{version}/{phone-number-id}/messages with Bearer token (developers.facebook.com/docs/whatsapp/cloud-api).
    Business-initiated messages outside the 24 hour window must use an APPROVED template (English and Arabic variants)."""

    kind, provider = "whatsapp", "meta"
    label_en, label_ar = "WhatsApp Business (Meta Cloud API)", "واتساب للأعمال (Meta)"
    doc_url = "https://developers.facebook.com/docs/whatsapp/cloud-api"
    public_fields = [("phone_number_id", "Phone number ID", True), ("waba_id", "WhatsApp Business Account ID", False), ("api_version", "API version (default v21.0)", False)]
    secret_fields = [("access_token", "Permanent access token", True), ("app_secret", "App secret (webhook signature)", True), ("verify_token", "Webhook verify token", True)]
    supports_webhooks = True

    def base(self, ctx):
        return f"https://graph.facebook.com/{ctx.pub('api_version', 'v21.0')}"

    def _h(self, ctx):
        return {"Authorization": f"Bearer {ctx.sec('access_token')}"}

    def test_connection(self, ctx):
        res = http.request("GET", f"{self.base(ctx)}/{ctx.pub('phone_number_id')}?fields=display_phone_number,verified_name", headers=self._h(ctx))
        d = res.json()
        return f"{d.get('verified_name', '')} {d.get('display_phone_number', '')}".strip()

    def send(self, ctx, to, body, *, template=None, lang="en"):
        to = to.lstrip("+")
        if template:
            payload = {"messaging_product": "whatsapp", "to": to, "type": "template", "template": {
                "name": template["name"], "language": {"code": template.get("language") or lang},
                "components": [{"type": "body", "parameters": [{"type": "text", "text": str(p)} for p in template.get("params", [])]}] if template.get("params") else []}}
        else:
            payload = {"messaging_product": "whatsapp", "recipient_type": "individual", "to": to, "type": "text", "text": {"preview_url": False, "body": body}}
        d = http.request("POST", f"{self.base(ctx)}/{ctx.pub('phone_number_id')}/messages", headers=self._h(ctx), json_body=payload).json()
        msgs = d.get("messages") or []
        if not msgs:
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), detail=json.dumps(d)[:200])
        return str(msgs[0].get("id"))

    def parse_webhook(self, ctx, headers, body, query=None):
        query = query or {}
        if query.get("hub.mode") == "subscribe":  # verification handshake
            ok = hmac.compare_digest(str(query.get("hub.verify_token", "")), ctx.sec("verify_token"))
            return ParsedWebhook(ok, "handshake", status="ignored", reply=query.get("hub.challenge") if ok else None)
        given = {k.lower(): v for k, v in headers.items()}.get("x-hub-signature-256", "")
        expected = "sha256=" + hmac.new(ctx.sec("app_secret").encode(), body, hashlib.sha256).hexdigest()
        p = json.loads(body.decode() or "{}")
        ids = [str(s.get("id")) + ":" + str(s.get("status")) for e in p.get("entry", []) for c in e.get("changes", []) for s in (c.get("value", {}).get("statuses") or [])]
        return ParsedWebhook(bool(given) and hmac.compare_digest(expected, given), ",".join(ids) or hashlib.sha256(body).hexdigest(), status="ignored", raw=p)


class TwilioAdapter(MessagingAdapter):
    """Twilio Programmable Messaging: POST /2010-04-01/Accounts/{sid}/Messages.json (Basic auth). Works for SMS (From = sender id / number /
    messaging service) and WhatsApp (From = whatsapp:+number). Status callbacks are signed with X-Twilio-Signature (HMAC-SHA1)."""

    provider = "twilio"
    label_en, label_ar = "Twilio", "تويليو"
    doc_url = "https://www.twilio.com/docs/messaging/api/message-resource"
    public_fields = [("account_sid", "Account SID", True), ("from_number", "From number or alphanumeric sender id", False), ("messaging_service_sid", "Messaging service SID (optional)", False)]
    secret_fields = [("auth_token", "Auth token", True)]
    supports_webhooks = True

    def __init__(self, kind: str):
        self.kind = kind
        self.label_en = f"Twilio ({'WhatsApp' if kind == 'whatsapp' else 'SMS'})"

    def _auth(self, ctx):
        return {"Authorization": "Basic " + base64.b64encode(f"{ctx.pub('account_sid')}:{ctx.sec('auth_token')}".encode()).decode()}

    def test_connection(self, ctx):
        d = http.request("GET", f"https://api.twilio.com/2010-04-01/Accounts/{ctx.pub('account_sid')}.json", headers=self._auth(ctx)).json()
        return f"account {d.get('friendly_name', '')} ({d.get('status', '')})"

    def send(self, ctx, to, body, *, template=None, lang="en"):
        sender = ctx.pub("from_number")
        data = {"To": ("whatsapp:" if self.kind == "whatsapp" else "") + to, "Body": body}
        if ctx.pub("messaging_service_sid"):
            data["MessagingServiceSid"] = ctx.pub("messaging_service_sid")
        else:
            data["From"] = ("whatsapp:" if self.kind == "whatsapp" and not sender.startswith("whatsapp:") else "") + sender
        d = http.request("POST", f"https://api.twilio.com/2010-04-01/Accounts/{ctx.pub('account_sid')}/Messages.json", headers=self._auth(ctx), form=data).json()
        if not d.get("sid"):
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), detail=json.dumps(d)[:200])
        return str(d["sid"])

    def parse_webhook(self, ctx, headers, body, query=None):
        from urllib.parse import parse_qsl

        params = dict(parse_qsl(body.decode()))
        url = (query or {}).get("_url", "")
        text = url + "".join(k + params[k] for k in sorted(params))
        expected = base64.b64encode(hmac.new(ctx.sec("auth_token").encode(), text.encode(), hashlib.sha1).digest()).decode()
        given = {k.lower(): v for k, v in headers.items()}.get("x-twilio-signature", "")
        return ParsedWebhook(bool(given) and hmac.compare_digest(expected, given), f"{params.get('MessageSid')}:{params.get('MessageStatus')}", status="ignored", raw=params)


class SmtpAdapter(MessagingAdapter):
    """SMTP e-mail (Django SMTP backend with explicit timeouts). DNS guidance: publish SPF (include your SMTP provider), DKIM (provider key) and DMARC."""

    kind, provider = "email", "smtp"
    label_en, label_ar = "E-mail (SMTP)", "البريد الإلكتروني (SMTP)"
    doc_url = "https://docs.djangoproject.com/en/5.2/topics/email/"
    public_fields = [("host", "SMTP host", True), ("port", "Port", True), ("username", "Username", False), ("use_tls", "Use STARTTLS (true/false)", False),
                     ("use_ssl", "Use SSL (true/false)", False), ("from_email", "From address", True), ("from_name", "From name", False)]
    secret_fields = [("password", "Password", False)]

    def _connection(self, ctx):
        from django.core.mail import get_connection

        flag = lambda n, d: str(ctx.pub(n, d)).lower() in ("1", "true", "yes")  # noqa: E731
        return get_connection("django.core.mail.backends.smtp.EmailBackend", host=ctx.pub("host"), port=int(ctx.pub("port", "587")), username=ctx.pub("username") or None,
                              password=ctx.secrets.get("password") or None, use_tls=flag("use_tls", "true"), use_ssl=flag("use_ssl", "false"), timeout=10, fail_silently=False)

    def test_connection(self, ctx):
        conn = self._connection(ctx)
        try:
            conn.open()
        except Exception as exc:
            raise IntegrationError("provider_unreachable", _("The provider could not be reached. Please try again or use another method."), detail=str(exc)[:200])
        finally:
            try:
                conn.close()
            except Exception:
                pass
        return f"connected to {ctx.pub('host')}"

    def send(self, ctx, to, body, *, template=None, lang="en", subject: str = "ProQatar"):
        from django.core.mail import EmailMessage

        sender = f"{ctx.pub('from_name')} <{ctx.pub('from_email')}>" if ctx.pub("from_name") else ctx.pub("from_email")
        try:
            EmailMessage(subject, body, sender, [to], connection=self._connection(ctx)).send()
        except Exception as exc:
            raise IntegrationError("provider_error", _("The provider is having problems. Please try again or use another method."), detail=str(exc)[:200], retryable=True)
        return "sent"


# ================================================================================ storage / OCR
class StorageAdapter(Adapter):
    kind = "storage"

    def test_connection(self, ctx: Ctx) -> str:
        from documents.storage import get_storage_for

        storage = get_storage_for(self.provider, ctx)
        key = f"healthcheck/{uuid.uuid4().hex}.txt"
        storage.save(key, b"ok")
        if storage.read(key) != b"ok":
            raise IntegrationError("storage_mismatch", _("The storage returned different data than was written."))
        storage.delete(key)
        return "write, read and delete succeeded"

    def sandbox_test(self, ctx, **kw):
        return {"detail": self.test_connection(ctx)}


class LocalStorageAdapter(StorageAdapter):
    provider, label_en, label_ar = "local", "Local private storage", "التخزين المحلي الخاص"


class S3StorageAdapter(StorageAdapter):
    provider, label_en, label_ar = "s3", "S3-compatible storage", "تخزين متوافق مع S3"
    doc_url = "https://docs.aws.amazon.com/AmazonS3/latest/API/Welcome.html"
    public_fields = [("endpoint_url", "Endpoint URL (blank for AWS)", False), ("bucket", "Bucket", True), ("region", "Region", False)]
    secret_fields = [("access_key", "Access key", True), ("secret_key", "Secret key", True)]


class OcrAdapter(Adapter):
    kind = "ocr"

    def test_connection(self, ctx):
        raise NotImplementedError

    def sandbox_test(self, ctx, **kw):
        return {"detail": self.test_connection(ctx)}


class StubOcrAdapter(OcrAdapter):
    provider, label_en, label_ar = "stub", "No OCR (manual entry)", "بدون قراءة آلية (إدخال يدوي)"

    def test_connection(self, ctx):
        return "stub extractor: fields are entered manually"


class TesseractOcrAdapter(OcrAdapter):
    provider, label_en, label_ar = "tesseract", "Tesseract OCR", "قراءة آلية (Tesseract)"
    doc_url = "https://tesseract-ocr.github.io/"
    public_fields = [("binary", "Path to tesseract (blank = search PATH)", False)]

    def test_connection(self, ctx):
        binary = ctx.pub("binary") or shutil.which("tesseract")
        if not binary:
            raise IntegrationError("dependency_missing", _("Tesseract is not installed on the server."))
        out = subprocess.run([binary, "--version"], capture_output=True, text=True, timeout=10)
        return (out.stdout or out.stderr).splitlines()[0] if (out.stdout or out.stderr) else "ok"


REGISTRY: dict[tuple[str, str], Adapter] = {}
for _a in (MyFatoorahAdapter(), SkipCashAdapter(), PayTabsAdapter(), BankGatewayAdapter(), MetaWhatsAppAdapter(), TwilioAdapter("whatsapp"), TwilioAdapter("sms"),
           SmtpAdapter(), LocalStorageAdapter(), S3StorageAdapter(), StubOcrAdapter(), TesseractOcrAdapter()):
    REGISTRY[(_a.kind, _a.provider)] = _a


def adapter_for(kind: str, provider: str) -> Adapter:
    try:
        return REGISTRY[(kind, provider)]
    except KeyError:
        raise IntegrationError("unknown_provider", _("Unknown integration."))
