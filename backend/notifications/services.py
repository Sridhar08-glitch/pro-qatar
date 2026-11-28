"""Notification service: in-app + e-mail + WhatsApp/SMS with bilingual templates and user preferences."""
from __future__ import annotations

from typing import Iterable

from django.db import IntegrityError, transaction

from .models import MessageTemplate, Notification, NotificationPreference
from .providers import ADAPTERS

# Built in bilingual templates. A MessageTemplate row with the same key overrides these.
DEFAULT_TEMPLATES: dict[str, dict[str, dict[str, str]]] = {
    "login_code": {
        "en": {"subject": "Your ProQatar sign-in code", "body": "Your ProQatar code is {code}. It expires in {minutes} minutes. If you did not ask for it, ignore this message."},
        "ar": {"subject": "رمز الدخول إلى برو قطر", "body": "رمزك في برو قطر هو {code}. تنتهي صلاحيته خلال {minutes} دقائق. إذا لم تطلبه فتجاهل هذه الرسالة."},
    },
    "verify_email": {
        "en": {"subject": "Confirm your e-mail", "body": "Confirm your e-mail address with this code: {code}."},
        "ar": {"subject": "تأكيد البريد الإلكتروني", "body": "أكّد بريدك الإلكتروني بهذا الرمز: {code}."},
    },
    "reset_password": {
        "en": {"subject": "Reset your password", "body": "Use this code to reset your password: {code}. It expires in {minutes} minutes."},
        "ar": {"subject": "إعادة تعيين كلمة المرور", "body": "استخدم هذا الرمز لإعادة تعيين كلمة المرور: {code}. تنتهي صلاحيته خلال {minutes} دقائق."},
    },
    "invitation": {
        "en": {"subject": "You are invited to join {company} on ProQatar", "body": "{inviter} invited you to join {company} as {role}. Accept the invitation: {link}"},
        "ar": {"subject": "دعوة للانضمام إلى {company} على برو قطر", "body": "دعاك {inviter} للانضمام إلى {company} بدور {role}. اقبل الدعوة: {link}"},
    },
    "generic": {
        "en": {"subject": "{title}", "body": "{body}"},
        "ar": {"subject": "{title}", "body": "{body}"},
    },
    "expiry_alert": {
        "en": {"subject": "{what} expires in {days} days", "body": "{owner}: {what} expires on {date} ({days} days). Renew now: {link}"},
        "ar": {"subject": "{what} تنتهي بعد {days} يوماً", "body": "{owner}: تنتهي {what} بتاريخ {date} (بعد {days} يوماً). جدّد الآن: {link}"},
    },
    "expired_alert": {
        "en": {"subject": "{what} has expired", "body": "{owner}: {what} expired on {date}. Renew now: {link}"},
        "ar": {"subject": "انتهت صلاحية {what}", "body": "{owner}: انتهت {what} بتاريخ {date}. جدّد الآن: {link}"},
    },
    "document_requested": {
        "en": {"subject": "Document needed: {doc}", "body": "We need {doc} for {ref}{due}. Upload it securely: {link}"},
        "ar": {"subject": "مطلوب مستند: {doc}", "body": "نحتاج {doc} للطلب {ref}{due}. ارفعه بأمان: {link}"},
    },
    "document_rejected": {
        "en": {"subject": "Document rejected: {doc}", "body": "{doc} for {ref} was not accepted: {reason}. Please upload it again: {link}"},
        "ar": {"subject": "تم رفض المستند: {doc}", "body": "لم يُقبل {doc} للطلب {ref}: {reason}. يرجى رفعه مجدداً: {link}"},
    },
    "document_reminder": {
        "en": {"subject": "Reminder: {doc} due {date}", "body": "Reminder: we still need {doc} for {ref} by {date}. Upload it: {link}"},
        "ar": {"subject": "تذكير: {doc} مطلوب قبل {date}", "body": "تذكير: ما زلنا بحاجة إلى {doc} للطلب {ref} قبل {date}. ارفعه هنا: {link}"},
    },
}


def render_template(key: str, lang: str, channel: str = "any", **ctx) -> tuple[str, str]:
    """Return (subject, body) for a template in the given language, DB override first."""
    lang = "ar" if lang == "ar" else "en"
    row = MessageTemplate.objects.filter(key=key, channel=channel).first() or MessageTemplate.objects.filter(key=key, channel="any").first()
    if row is not None:
        subject, body = getattr(row, f"subject_{lang}") or row.subject_en, getattr(row, f"body_{lang}") or row.body_en
    else:
        tpl = DEFAULT_TEMPLATES.get(key, DEFAULT_TEMPLATES["generic"])[lang]
        subject, body = tpl["subject"], tpl["body"]

    class _Safe(dict):
        def __missing__(self, k):
            return "{" + k + "}"

    return subject.format_map(_Safe(ctx)), body.format_map(_Safe(ctx))


def get_prefs(user) -> NotificationPreference:
    prefs, _ = NotificationPreference.objects.get_or_create(user=user)
    return prefs


def send_message(user, channel: str, template_key: str, lang: str | None = None, to: str | None = None, **ctx):
    """Send one templated message to a user over one channel (no preference checks)."""
    lang = lang or user.language
    subject, body = render_template(template_key, lang, channel, **ctx)
    recipient = to or (user.email if channel == "email" else user.phone)
    template = None
    if channel == "whatsapp":
        row = MessageTemplate.objects.filter(key=template_key).first()
        name = getattr(row, f"wa_template_{'ar' if lang == 'ar' else 'en'}", "") if row else ""
        if name:  # an approved Meta template is required outside the 24 hour window
            import re

            body_tpl = getattr(row, f"body_{'ar' if lang == 'ar' else 'en'}") or row.body_en
            template = {"name": name, "language": "ar" if lang == "ar" else "en", "params": [ctx.get(k, "") for k in re.findall(r"\{(\w+)\}", body_tpl)]}
    return ADAPTERS[channel].send(recipient or "", subject, body, user=user, template_key=template_key, template=template, lang=lang)


def notify(
    user,
    kind: str,
    *,
    title_en: str,
    title_ar: str = "",
    body_en: str = "",
    body_ar: str = "",
    tone: str = "info",
    link: str = "",
    dedupe_key: str = "",
    company=None,
    channels: Iterable[str] = ("in_app", "email"),
    data: dict | None = None,
    template_key: str = "generic",
    template_ctx: dict | None = None,
) -> Notification | None:
    """Create an in-app notification (idempotent via ``dedupe_key``) and fan out to the user's chosen channels."""
    prefs = get_prefs(user)
    created: Notification | None = None
    if "in_app" in channels and prefs.in_app:
        try:
            with transaction.atomic():
                created = Notification.objects.create(
                    user=user, company=company, kind=kind, tone=tone, title_en=title_en, title_ar=title_ar or title_en,
                    body_en=body_en, body_ar=body_ar or body_en, link=link, data=data or {}, dedupe_key=dedupe_key,
                )
        except IntegrityError:
            return None  # already sent (idempotent): do not send external copies again either
    elif dedupe_key and Notification.objects.filter(user=user, dedupe_key=dedupe_key).exists():
        return None

    ar = user.language == "ar"
    title, body = (title_ar or title_en, body_ar or body_en) if ar else (title_en, body_en)
    ctx = {"title": title, "body": body + (f" {link}" if link else "")}
    ctx.update(template_ctx or {})
    for channel in ("email", "whatsapp", "sms"):
        if channel in channels and getattr(prefs, channel, False):
            if channel == "email" and not user.email:
                continue
            if channel != "email" and not user.phone:
                continue
            send_message(user, channel, template_key, **ctx)
    return created


def company_recipients(company, roles: Iterable[str] = ("owner", "admin", "hr", "manager", "finance")):
    from accounts.models import User

    return User.objects.filter(memberships__company=company, memberships__is_active=True, memberships__role__in=list(roles), is_active=True).distinct()


def owner_recipients(company=None, individual=None, roles: Iterable[str] = ("owner", "admin", "hr", "manager", "finance")):
    """Users to tell about something that belongs to a company or an individual."""
    if company is not None:
        return list(company_recipients(company, roles))
    if individual is not None:
        return [individual.user]
    return []


def notify_owner(company=None, individual=None, roles: Iterable[str] = ("owner", "admin", "hr", "manager", "finance"), **kwargs) -> int:
    count = 0
    for user in owner_recipients(company, individual, roles):
        if notify(user, company=company, **kwargs):
            count += 1
    return count


def notify_staff(users: Iterable, kind: str, **kwargs) -> int:
    n = 0
    for user in users:
        if notify(user, kind, **kwargs):
            n += 1
    return n
