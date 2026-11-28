"""Integrations hub: configuration, health, go-live guard, webhook inbox, sending and card checkout."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from urllib.parse import urlencode

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from core.errors import APIError, conflict

from .adapters import Ctx, ParsedWebhook, adapter_for
from .crypto import decrypt_secrets, encrypt_secrets, mask
from .http import IntegrationError
from .models import IntegrationConfig, PaymentMethodPolicy, WebhookInbox

CARD_PROVIDERS = ("myfatoorah", "skipcash", "paytabs")


# ------------------------------------------------------------------------------ configuration
def get_config(kind: str, provider: str, create: bool = False) -> IntegrationConfig | None:
    adapter_for(kind, provider)
    cfg = IntegrationConfig.objects.filter(kind=kind, provider=provider).first()
    if cfg is None and create:
        a = adapter_for(kind, provider)
        cfg = IntegrationConfig.objects.create(kind=kind, provider=provider, display_name_en=a.label_en, display_name_ar=a.label_ar)
    return cfg


def context_for(cfg: IntegrationConfig) -> Ctx:
    return Ctx(mode=cfg.mode, public=cfg.public_config or {}, secrets=decrypt_secrets(cfg.secrets_enc))


def active_config(kind: str, provider: str | None = None) -> IntegrationConfig | None:
    qs = IntegrationConfig.objects.filter(kind=kind, enabled=True)
    if provider:
        qs = qs.filter(provider=provider)
    return qs.first()


def serialize(cfg: IntegrationConfig | None, kind: str, provider: str) -> dict:
    a = adapter_for(kind, provider)
    data = a.describe()
    secrets = decrypt_secrets(cfg.secrets_enc) if cfg else {}
    data.update({
        "configured": cfg is not None, "enabled": bool(cfg and cfg.enabled), "mode": cfg.mode if cfg else "test",
        "display_name": {"en": (cfg.display_name_en if cfg else "") or a.label_en, "ar": (cfg.display_name_ar if cfg else "") or a.label_ar},
        "public_config": cfg.public_config if cfg else {},
        "secrets": {name: {"set": bool(secrets.get(name)), "masked": mask(secrets.get(name, ""))} for name, _l, _r in a.secret_fields},
        "health": cfg.health if cfg else "unknown", "last_success_at": cfg.last_success_at if cfg else None, "last_failure_at": cfg.last_failure_at if cfg else None,
        "last_error": cfg.last_error if cfg else "", "rate_limit_per_min": cfg.rate_limit_per_min if cfg else 60,
        "checklist": checklist(cfg, kind, provider), "webhook": webhook_info(kind, provider) if a.supports_webhooks else None,
    })
    return data


@transaction.atomic
def save_config(kind: str, provider: str, data: dict, user, request=None) -> IntegrationConfig:
    a = adapter_for(kind, provider)
    cfg = get_config(kind, provider, create=True)
    if "public_config" in data:
        allowed = {n for n, _l, _r in a.public_fields}
        cfg.public_config = {**(cfg.public_config or {}), **{k: v for k, v in data["public_config"].items() if k in allowed}}
    if "secrets" in data:
        allowed = {n for n, _l, _r in a.secret_fields}
        current = decrypt_secrets(cfg.secrets_enc)
        for k, v in data["secrets"].items():
            if k in allowed and v not in (None, ""):  # blank = keep the stored secret
                current[k] = v
        cfg.secrets_enc = encrypt_secrets(current)
    for key in ("display_name_en", "display_name_ar", "rate_limit_per_min"):
        if key in data:
            setattr(cfg, key, data[key])
    # credentials changed: previous evidence no longer proves anything
    cfg.test_connection_passed_at = cfg.sandbox_passed_at = None
    if cfg.enabled and cfg.mode == "live":
        cfg.enabled = False
    cfg.updated_by = user
    cfg.save()
    audit("integration.saved", actor=user, obj=cfg, request=request, kind=kind, provider=provider, fields=sorted((data.get("public_config") or {}).keys()) + sorted((data.get("secrets") or {}).keys()))
    return cfg


def rotate_secret(kind: str, provider: str, field: str, value: str, user, request=None) -> IntegrationConfig:
    if not value:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"value": [_("This field is required.")]})
    cfg = save_config(kind, provider, {"secrets": {field: value}}, user, request)
    audit("integration.secret_rotated", actor=user, obj=cfg, request=request, field=field)
    return cfg


def credentials_saved(cfg: IntegrationConfig | None, a) -> bool:
    if cfg is None:
        return False
    secrets = decrypt_secrets(cfg.secrets_enc)
    return all((cfg.public_config or {}).get(n) for n, _l, r in a.public_fields if r) and all(secrets.get(n) for n, _l, r in a.secret_fields if r)


def checklist(cfg: IntegrationConfig | None, kind: str, provider: str) -> dict:
    a = adapter_for(kind, provider)
    items = [{"key": "credentials", "done": credentials_saved(cfg, a), "label": {"en": "Credentials saved", "ar": "تم حفظ بيانات الاعتماد"}},
             {"key": "test_connection", "done": bool(cfg and cfg.test_connection_passed_at), "label": {"en": "Connection test passed", "ar": "نجح اختبار الاتصال"}},
             {"key": "sandbox", "done": bool(cfg and cfg.sandbox_passed_at), "label": {"en": "Sandbox test passed", "ar": "نجح اختبار البيئة التجريبية"}}]
    if a.supports_webhooks:
        items.append({"key": "webhook_registered", "done": bool(cfg and cfg.webhook_registered_at), "label": {"en": "Webhook URL registered at the provider", "ar": "تم تسجيل رابط الإشعارات لدى المزود"}})
        items.append({"key": "webhook_received", "done": bool(cfg and cfg.webhook_received_at), "label": {"en": "A signed webhook was received", "ar": "تم استلام إشعار موقّع"}})
    if kind == "payment" and a.supports_refund:
        items.append({"key": "refund_checked", "done": bool(cfg and cfg.refund_checked_at), "label": {"en": "Refund path checked", "ar": "تم التحقق من مسار الاسترجاع"}})
    return {"items": items, "ready_for_live": all(i["done"] for i in items)}


def set_enabled(cfg: IntegrationConfig, enabled: bool, mode: str | None, user, request=None) -> IntegrationConfig:
    mode = mode or cfg.mode
    if mode not in ("test", "live"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"mode": [_("Use test or live.")]})
    a = adapter_for(cfg.kind, cfg.provider)
    if getattr(a, "provider", "") == "bank_gateway":
        raise APIError("not_implemented", _("This integration is documented as an extension point and is not implemented yet."), 400)
    if enabled and not credentials_saved(cfg, a):
        raise APIError("credentials_missing", _("The provider credentials are not saved yet."), 400)
    if enabled and mode == "live" and not checklist(cfg, cfg.kind, cfg.provider)["ready_for_live"]:
        raise conflict("go_live_checklist_incomplete", _("Live mode needs every item of the go-live checklist to be done."), {"checklist": checklist(cfg, cfg.kind, cfg.provider)["items"]})
    if mode != cfg.mode:  # switching mode invalidates the evidence gathered in the other mode
        cfg.test_connection_passed_at = cfg.sandbox_passed_at = cfg.webhook_received_at = cfg.refund_checked_at = None
    cfg.enabled, cfg.mode, cfg.updated_by = enabled, mode, user
    cfg.save()
    audit("integration.enabled" if enabled else "integration.disabled", actor=user, obj=cfg, request=request, mode=mode)
    return cfg


# ------------------------------------------------------------------------------ health + alerts
def record_success(cfg: IntegrationConfig) -> None:
    IntegrationConfig.objects.filter(pk=cfg.pk).update(health="ok", last_success_at=timezone.now(), last_error="")


def record_failure(cfg: IntegrationConfig, err: IntegrationError) -> None:
    now = timezone.now()
    redacted = f"{err.code} {err.status or ''}: {err.detail}"[:300]
    IntegrationConfig.objects.filter(pk=cfg.pk).update(health="failing", last_failure_at=now, last_error=redacted)
    cfg.refresh_from_db()
    if cfg.last_alert_at is None or cfg.last_alert_at < now - dt.timedelta(hours=1):
        from accounts.models import User
        from notifications.services import notify_staff

        IntegrationConfig.objects.filter(pk=cfg.pk).update(last_alert_at=now)
        admins = User.objects.filter(kind="staff", staff_role__in=("admin", "finance"), is_active=True)
        notify_staff(admins, "system", tone="bad", title_en=f"Integration problem: {cfg.display_name_en or cfg.provider}", title_ar=f"مشكلة في التكامل: {cfg.display_name_ar or cfg.provider}",
                     body_en=redacted, body_ar=redacted, link="/settings/integrations", dedupe_key=f"integration-fail-{cfg.pk}-{now:%Y%m%d%H}", channels=("in_app",))


def _run(cfg: IntegrationConfig, fn, *args, **kwargs):
    try:
        result = fn(*args, **kwargs)
    except IntegrationError as err:
        record_failure(cfg, err)
        raise
    record_success(cfg)
    return result


# ------------------------------------------------------------------------------ verification tools
def test_connection(cfg: IntegrationConfig, user, request=None) -> dict:
    a = adapter_for(cfg.kind, cfg.provider)
    try:
        detail = _run(cfg, a.test_connection, context_for(cfg))
    except IntegrationError as err:
        audit("integration.test_failed", actor=user, obj=cfg, request=request, code=err.code)
        return {"ok": False, "code": err.code, "message": str(err.message), "detail": err.detail}
    cfg.test_connection_passed_at = timezone.now()
    cfg.save(update_fields=["test_connection_passed_at"])
    audit("integration.test_passed", actor=user, obj=cfg, request=request)
    return {"ok": True, "detail": detail}


def sandbox_test(cfg: IntegrationConfig, user, params: dict, request=None) -> dict:
    a = adapter_for(cfg.kind, cfg.provider)
    if cfg.mode == "live":
        raise conflict("sandbox_needs_test_mode", _("Run the sandbox test in test mode."))
    if not credentials_saved(cfg, a):
        raise APIError("credentials_missing", _("The provider credentials are not saved yet."), 400)
    try:
        if cfg.kind == "payment":
            params = {**params, "return_url": return_url_for(cfg.provider), "callback_url": webhook_info(cfg.kind, cfg.provider)["webhook_url"]}
        result = _run(cfg, a.sandbox_test, context_for(cfg), **params)
    except IntegrationError as err:
        audit("integration.sandbox_failed", actor=user, obj=cfg, request=request, code=err.code)
        return {"ok": False, "code": err.code, "message": str(err.message), "detail": err.detail}
    cfg.sandbox_passed_at = timezone.now()
    cfg.save(update_fields=["sandbox_passed_at"])
    audit("integration.sandbox_passed", actor=user, obj=cfg, request=request)
    return {"ok": True, **result}


def mark_webhook_registered(cfg: IntegrationConfig, user, request=None) -> IntegrationConfig:
    cfg.webhook_registered_at = timezone.now()
    cfg.save(update_fields=["webhook_registered_at"])
    audit("integration.webhook_registered", actor=user, obj=cfg, request=request)
    return cfg


def mark_refund_checked(cfg: IntegrationConfig, user, request=None) -> IntegrationConfig:
    cfg.refund_checked_at = timezone.now()
    cfg.save(update_fields=["refund_checked_at"])
    audit("integration.refund_checked", actor=user, obj=cfg, request=request)
    return cfg


def webhook_info(kind: str, provider: str) -> dict:
    base = settings.PUBLIC_BASE_URL.rstrip("/")
    return {"webhook_url": f"{base}/api/v1/integrations/webhooks/{kind}/{provider}/", "return_url": return_url_for(provider) if kind == "payment" else None}


def return_url_for(provider: str) -> str:
    return f"{settings.PUBLIC_BASE_URL.rstrip('/')}/api/v1/integrations/return/{provider}/"


# ------------------------------------------------------------------------------ webhooks
def receive_webhook(kind: str, provider: str, headers: dict, body: bytes, query: dict | None = None, url: str = "") -> tuple[WebhookInbox | None, ParsedWebhook | None]:
    """Store the webhook in the inbox, verify its signature and process it (idempotently)."""
    cfg = get_config(kind, provider)
    if cfg is None:
        raise APIError("not_found", _("Not found."), 404)
    a = adapter_for(kind, provider)
    safe_headers = {k: v for k, v in headers.items() if k.lower() not in ("cookie", "authorization")}
    inbox = WebhookInbox.objects.create(config=cfg, headers=safe_headers, body=body.decode("utf-8", "replace")[:100_000])
    try:
        parsed = a.parse_webhook(context_for(cfg), headers, body, {**(query or {}), "_url": url})
    except (IntegrationError, ValueError, KeyError) as exc:
        inbox.status, inbox.error = "rejected", str(exc)[:300]
        inbox.save(update_fields=["status", "error"])
        return inbox, None
    inbox.signature_valid, inbox.event_id = parsed.valid, parsed.event_id[:160]
    if not parsed.valid:
        inbox.status, inbox.error = "rejected", "invalid signature"
        inbox.save(update_fields=["status", "signature_valid", "event_id", "error"])
        return inbox, parsed
    IntegrationConfig.objects.filter(pk=cfg.pk).update(webhook_received_at=timezone.now())
    if parsed.event_id and parsed.event_id != "handshake" and WebhookInbox.objects.filter(config=cfg, event_id=inbox.event_id, status="processed").exists():
        inbox.status = "duplicate"
        inbox.save(update_fields=["status", "signature_valid", "event_id"])
        return inbox, parsed
    process_inbox(inbox, parsed, a)
    return inbox, parsed


def process_inbox(inbox: WebhookInbox, parsed: ParsedWebhook | None = None, a=None) -> WebhookInbox:
    cfg = inbox.config
    a = a or adapter_for(cfg.kind, cfg.provider)
    try:
        if parsed is None:
            parsed = a.parse_webhook(context_for(cfg), inbox.headers, inbox.body.encode(), {})
            if not parsed.valid:
                inbox.status, inbox.error = "rejected", "invalid signature"
                inbox.save(update_fields=["status", "error"])
                return inbox
        if cfg.kind == "payment" and parsed.status in ("paid", "failed", "pending", "refunded"):
            from billing.services import apply_provider_status

            outcome = apply_provider_status(cfg.provider, parsed.provider_ref, parsed.payment_key, parsed.status, source="webhook")
            inbox.status = "processed" if outcome != "unknown_payment" else "ignored"
            inbox.error = "" if outcome != "unknown_payment" else "no matching payment"
        else:
            inbox.status = "ignored"
    except Exception as exc:  # recorded, never raised to the provider: staff can replay
        inbox.status, inbox.error = "failed", str(exc)[:300]
    inbox.processed_at = timezone.now()
    inbox.save()
    return inbox


def replay(inbox: WebhookInbox, user, request=None) -> WebhookInbox:
    inbox.replay_count += 1
    inbox.save(update_fields=["replay_count"])
    audit("integration.webhook_replayed", actor=user, obj=inbox, request=request, config=str(inbox.config))
    return process_inbox(inbox)


# ------------------------------------------------------------------------------ messaging
def send_via(kind: str, to: str, body: str, *, template: dict | None = None, lang: str = "en", subject: str = "ProQatar") -> tuple[str, str]:
    """Send through the enabled integration of ``kind``. Returns (status, detail): ``sent`` | ``logged`` (nothing enabled) | ``failed``."""
    cfg = active_config(kind)
    if cfg is None:
        return "logged", "no enabled integration"
    a = adapter_for(kind, cfg.provider)
    try:
        if kind == "email":
            ref = _run(cfg, a.send, context_for(cfg), to, body, subject=subject)
        else:
            ref = _run(cfg, a.send, context_for(cfg), to, body, template=template, lang=lang)
        return "sent", ref
    except IntegrationError as err:
        return "failed", f"{err.code}: {err.detail}"[:300]


# ------------------------------------------------------------------------------ payment policy
def policy_for(customer_type: str) -> PaymentMethodPolicy:
    obj, _created = PaymentMethodPolicy.objects.get_or_create(customer_type=customer_type, defaults={"methods": ["wallet", "bank_transfer", "fawran", "card"]})
    return obj


def enabled_card_providers() -> list[str]:
    return [c.provider for c in IntegrationConfig.objects.filter(kind="payment", enabled=True, provider__in=CARD_PROVIDERS)]


def available_methods(customer_type: str, amount_minor: int | None = None) -> dict:
    from core.models import BusinessProfile

    policy = policy_for(customer_type)
    profile = BusinessProfile.get()
    cards = enabled_card_providers()
    methods = []
    for m in policy.methods:
        if m == "card" and not cards:
            continue
        if m in ("bank_transfer", "fawran") and (profile.is_missing("bank_iban") or profile.is_missing("bank_account_name")):
            continue
        methods.append(m)
    if amount_minor is not None:
        if amount_minor < policy.min_minor or (policy.max_minor is not None and amount_minor > policy.max_minor):
            methods = [m for m in methods if m == "wallet"]
    default_card = policy.default_card_provider if policy.default_card_provider in cards else (cards[0] if cards else "")
    return {"methods": methods, "card_providers": cards, "default_card_provider": default_card, "currency": "QAR",
            "min_minor": policy.min_minor, "max_minor": policy.max_minor,
            "surcharge": {"pct": str(policy.surcharge_pct), "fixed_minor": policy.surcharge_fixed_minor},
            "card_configured": bool(cards)}


def surcharge_minor(customer_type: str, amount_minor: int) -> int:
    policy = policy_for(customer_type)
    return int(round(amount_minor * float(policy.surcharge_pct) / 100)) + policy.surcharge_fixed_minor


def start_card_payment(provider: str, *, reference: str, amount_minor: int, customer: dict, lang: str = "en") -> dict:
    cfg = active_config("payment", provider)
    if cfg is None or provider not in CARD_PROVIDERS:
        raise APIError("provider_disabled", _("This payment method is not available yet."), 503)
    a = adapter_for("payment", provider)
    return _run(cfg, a.create_payment, context_for(cfg), reference=reference, amount_minor=amount_minor, customer=customer,
                return_url=return_url_for(provider), callback_url=webhook_info("payment", provider)["webhook_url"], lang=lang)


def provider_status(provider: str, provider_ref: str) -> str:
    cfg = active_config("payment", provider)
    if cfg is None:
        raise IntegrationError("provider_disabled", _("This payment method is not available yet."))
    return _run(cfg, adapter_for("payment", provider).get_status, context_for(cfg), provider_ref)


def provider_refund(provider: str, provider_ref: str, amount_minor: int, reason: str) -> dict:
    cfg = active_config("payment", provider)
    if cfg is None:
        raise IntegrationError("provider_disabled", _("This payment method is not available yet."))
    return _run(cfg, adapter_for("payment", provider).refund, context_for(cfg), provider_ref, amount_minor, reason)
