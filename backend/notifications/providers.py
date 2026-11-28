"""Messaging channels (e-mail, WhatsApp, SMS).

Delivery goes through the Integrations hub: when the owner enables a provider (with keys) in the staff dashboard, that provider
is used; until then WhatsApp and SMS are only LOGGED and e-mail uses the Django e-mail backend (console in development).
Demo recipients never receive anything real. Every attempt is recorded in ``OutboundMessage``.
"""
from __future__ import annotations

import logging

from django.conf import settings
from django.core.mail import send_mail

from .models import OutboundMessage

logger = logging.getLogger("proqatar.messaging")


class ChannelAdapter:
    channel = ""

    def send(self, to: str, subject: str, body: str, user=None, template_key: str = "", template: dict | None = None, lang: str = "en") -> OutboundMessage:
        def record(status: str, provider: str, error: str = "") -> OutboundMessage:
            return OutboundMessage.objects.create(channel=self.channel, to=to or "", subject=subject, body=body, status=status, provider=provider,
                                                  error=error[:300], user=user, template_key=template_key)

        if user is not None and getattr(user, "is_demo", False):
            return record("logged", "demo-skipped")  # demo recipients never receive real messages
        if not to:
            return record("failed", "", "no recipient")
        from integrations import services as hub

        status, detail = hub.send_via(self.channel, to, body, template=template, lang=lang, subject=subject)
        if status == "sent":
            return record("sent", (hub.active_config(self.channel).provider if hub.active_config(self.channel) else ""))
        if status == "failed":
            logger.warning("%s delivery failed: %s", self.channel, detail)
            return record("failed", "", detail)
        # nothing enabled in the hub
        if self.channel == "email":
            try:
                send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)
                return record("sent", "django-backend")
            except Exception as exc:
                return record("failed", "django-backend", str(exc))
        logger.info("[%s not configured] would send to %s: %s", self.channel, to, body[:120])
        return record("logged", "not-configured")


class EmailAdapter(ChannelAdapter):
    channel = "email"


class WhatsAppAdapter(ChannelAdapter):
    channel = "whatsapp"


class SmsAdapter(ChannelAdapter):
    channel = "sms"


ADAPTERS: dict[str, ChannelAdapter] = {"email": EmailAdapter(), "whatsapp": WhatsAppAdapter(), "sms": SmsAdapter()}
