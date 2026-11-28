"""DEMO ONLY: dummy business details for the showcase. Recorded in a snapshot so purge restores 'not configured'."""
from __future__ import annotations

import datetime as dt

from django.utils import timezone

from .models import BusinessProfile, DemoSnapshot, PolicyDocument

DEMO_NOTE = "DEMO ONLY: do not transfer money"
DEMO_VALUES = {
    "legal_name_en": "ProQatar Business Services W.L.L. (demo)", "legal_name_ar": "برو قطر لخدمات الأعمال ذ.م.م (تجريبي)",
    "trade_name_en": "ProQatar", "trade_name_ar": "برو قطر",
    "cr_no": "DEMO-000000", "licence_no": "DEMO-L-000000", "tax_no": "DEMO-T-000000", "tax_details": "Demo tax details (not real).",
    "address_en": "West Bay, Doha, Qatar (demo address)", "address_ar": "الخليج الغربي، الدوحة، قطر (عنوان تجريبي)",
    "map_url": "https://maps.example.com/?q=doha-demo", "phone": "+974 4400 0000", "whatsapp": "+974 5500 0000", "email": "hello@proqatar.example.com",
    "support_email": "support@proqatar.example.com", "support_phone": "+974 4400 0001",
    "opening_hours": [{"days_en": "Sunday to Thursday", "days_ar": "الأحد إلى الخميس", "from": "08:00", "to": "17:00"}],
    "social_links": {"instagram": "https://example.com/proqatar-demo", "linkedin": "https://example.com/proqatar-demo"},
    "bank_name": "Demo Bank (not real)", "bank_account_name": "ProQatar Demo Account", "bank_iban": "QA00DEMO000000000000000000000",
    "bank_reference_rules_en": DEMO_NOTE + ". Use the invoice number as the transfer reference.",
    "bank_reference_rules_ar": "للعرض التجريبي فقط: لا تحوّل أي مبلغ. استخدم رقم الفاتورة كمرجع للتحويل.",
}
DEMO_POLICIES = {
    "privacy": ("Privacy policy (Demo text)", "سياسة الخصوصية (نص تجريبي)", "Demo text. Replace with the real privacy policy before launch.", "نص تجريبي. استبدله بسياسة الخصوصية الحقيقية قبل الإطلاق."),
    "terms": ("Terms of service (Demo text)", "شروط الخدمة (نص تجريبي)", "Demo text. Replace with the real terms before launch.", "نص تجريبي. استبدله بالشروط الحقيقية قبل الإطلاق."),
    "refund": ("Refund policy (Demo text)", "سياسة الاسترجاع (نص تجريبي)", "Demo text. Replace with the real refund policy before launch.", "نص تجريبي. استبدله بسياسة الاسترجاع الحقيقية قبل الإطلاق."),
}


def _logo_png() -> bytes:
    from PIL import Image, ImageDraw

    import io

    img = Image.new("RGB", (256, 256), (110, 24, 48))
    draw = ImageDraw.Draw(img)
    draw.rectangle((60, 60, 196, 196), outline=(214, 178, 94), width=10)
    draw.polygon([(128, 84), (172, 128), (128, 172), (84, 128)], fill=(214, 178, 94))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def load_business(by=None) -> None:
    """Fill the profile with dummy values and remember what was there (called inside a demo capture so created rows are tracked)."""
    from django.core.files.uploadedfile import SimpleUploadedFile

    from documents.uploads import store_upload

    profile = BusinessProfile.get()
    snapshot = {}
    for field, value in DEMO_VALUES.items():
        snapshot[field] = {"before": getattr(profile, field), "demo": value}
        setattr(profile, field, value)
    logo = store_upload(SimpleUploadedFile("demo-logo.png", _logo_png(), "image/png"), uploader=by, purpose="document", allowed=["png"], max_mb=2)
    snapshot["logo"] = {"before": profile.logo_id, "demo": logo.id}
    profile.logo = logo
    profile.save()
    DemoSnapshot.objects.update_or_create(key="business_profile", defaults={"data": snapshot})
    for kind, (te, ta, be, ba) in DEMO_POLICIES.items():
        if not PolicyDocument.objects.filter(kind=kind).exists():
            PolicyDocument.objects.create(kind=kind, version=1, title_en=te, title_ar=ta, body_en=be, body_ar=ba, effective_from=dt.date(2020, 1, 1))


def restore_business() -> dict:
    """Put back every field that still holds its demo value (fields edited since are left alone)."""
    snap = DemoSnapshot.objects.filter(key="business_profile").first()
    if snap is None:
        return {"restored": []}
    profile = BusinessProfile.get()
    restored = []
    for field, vals in snap.data.items():
        if field == "logo":
            if profile.logo_id == vals["demo"]:
                profile.logo_id = vals["before"]
                restored.append(field)
            continue
        if getattr(profile, field) == vals["demo"]:
            setattr(profile, field, vals["before"])
            restored.append(field)
    profile.save()
    snap.delete()
    return {"restored": restored}
