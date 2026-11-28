"""Create DRAFT government updates from the researched rule changes. Never published automatically: staff verify first."""
from __future__ import annotations

import json
from pathlib import Path

from django.conf import settings

from catalogue.models import Authority, Service
from catalogue.research import RESEARCH_DIR

from .models import GovernmentUpdate, UpdateServiceChange

# key -> (substring that identifies the research finding, title en, title ar, authority, type, severity, services, effective date text)
FINDINGS = [
    ("labour-work-permit-fee", "Work permit fee is QR100 per year (Decision 32/2025)", "Work permit fee changed (Ministry of Labour Decision 32/2025)", "تغيير رسوم تصريح العمل (قرار وزارة العمل 32 لسنة 2025)", "MOL", "fee_change", "important", ["work-visa", "contract-auth", "recruit"]),
    ("labour-wps", "WPS deadline rule changed by Decision 50/2026", "Wage Protection System deadline rule changed (Decision 50/2026)", "تغيير قاعدة موعد نظام حماية الأجور (قرار 50 لسنة 2026)", "MOL", "deadline", "important", ["wps"]),
    ("labour-law-9-2026", "Law No. 9 of 2026", "Labour Law amended by Law No. 9 of 2026", "تعديل قانون العمل بالقانون رقم 9 لسنة 2026", "MOL", "process_change", "info", ["labour-case", "contract-amend"]),
    ("labour-noc", "'noc' is discontinued", "No-objection certificate no longer a government service", "لم تعد شهادة عدم الممانعة خدمة حكومية", "MOL", "service_suspended", "info", ["noc", "transfer"]),
    ("residence-exit-permit", "Exit permits no longer needed", "Exit permits no longer needed for almost all workers", "لم يعد تصريح الخروج مطلوباً لمعظم العمال", "MOI", "process_change", "info", ["exit-permit"]),
    ("residence-grace", "Post-cancellation grace period is now 14 days", "Grace period after residence cancellation is now 14 days", "فترة السماح بعد إلغاء الإقامة أصبحت 14 يوماً", "MOI", "deadline", "important", ["rp-cancel"]),
    ("residence-extension", "Free automatic one-month entry-visa extension ended", "Free automatic one-month entry visa extension ended on 7 June 2026", "انتهى التمديد التلقائي المجاني لتأشيرة الدخول لمدة شهر في 7 يونيو 2026", "MOI", "process_change", "info", ["visa-extend"]),
    ("documents-notarisation", "Notarisation of a first-time incorporation contract is exempt", "Notarisation of a first-time incorporation contract is exempt from MOJ fees (Decision 5/2026)", "إعفاء توثيق عقد التأسيس الأول من رسوم وزارة العدل (قرار 5 لسنة 2026)", "MOJ", "fee_change", "important", ["moa", "notarise"]),
    ("company-cr-fee", "Government fee for CR issuance and renewal is 500 QAR per year", "Commercial registration fee set at QAR 500 per year (Decision 60/2024)", "رسم السجل التجاري 500 ريال سنوياً (قرار 60 لسنة 2024)", "MOCI", "fee_change", "important", ["cr-llc", "cr-renew"]),
    ("licences-chamber-fee", "Chamber fees: LLC flat QAR 500", "Qatar Chamber fee for LLCs is a flat QAR 500 (since 20 Oct 2024)", "رسم غرفة قطر للشركات ذات المسؤولية المحدودة 500 ريال ثابتة (منذ 20 أكتوبر 2024)", "QCC", "fee_change", "important", ["chamber-new", "chamber-renew"]),
    ("health-qid-card", "Since 17 April 2026 the QID replaces the printed health card", "The QID replaces the printed health card (from 17 April 2026)", "بطاقة الهوية تحل محل البطاقة الصحية المطبوعة (من 17 أبريل 2026)", "MOPH", "process_change", "important", ["hc-new", "hc-renew", "hc-replace"]),
    ("property-lease-fee", "Government fee flat QAR 250 per unit since Law 8 of 2026", "Tenancy contract registration fee is a flat QAR 250 per unit (Law 8 of 2026)", "رسم تسجيل عقد الإيجار 250 ريالاً ثابتة للوحدة (القانون 8 لسنة 2026)", "MOM", "fee_change", "important", ["ejari"]),
    ("tax-daman", "GRSIA now trades as Daman", "GRSIA now operates as Daman (30 Nov 2025)", "الهيئة العامة للتقاعد والتأمينات الاجتماعية تعمل الآن باسم «دمان» (30 نوفمبر 2025)", "GRSIA", "process_change", "info", ["grsia"]),
    ("tax-wht-contracts", "WHT declarations must now carry contract reference numbers", "Withholding tax declarations must carry contract reference numbers (from Nov 2025)", "يجب أن تتضمن إقرارات الضريبة المقتطعة أرقام مرجعية للعقود (منذ نوفمبر 2025)", "GTA", "process_change", "important", ["wht", "contract-reporting"]),
]


def create_research_drafts(directory: Path | None = None) -> dict:
    directory = Path(directory or RESEARCH_DIR)
    corrections: list[tuple[str, str, str]] = []
    sources_by_service: dict[str, list[dict]] = {}
    for path in sorted(directory.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for c in data.get("catalogue_corrections", []):
            corrections.append((path.stem, c if isinstance(c, str) else json.dumps(c, ensure_ascii=False), ""))
        for s in data.get("services", []):
            sources_by_service[s["id"]] = [x for x in (s.get("sources") or []) if x.get("type") == "official"] or (s.get("sources") or [])
    created = existing = 0
    for key, needle, title_en, title_ar, auth, utype, severity, slugs in FINDINGS:
        reference = f"RESEARCH-{key}"
        finding = next((text for _, text, _x in corrections if needle.lower() in text.lower()), None)
        if finding is None:
            continue
        if GovernmentUpdate.objects.filter(reference_no=reference).exists():
            existing += 1
            continue
        authority = Authority.objects.filter(code=auth).first() or Authority.objects.get(code="PRO")
        src = []
        for slug in slugs:
            for s in sources_by_service.get(slug, [])[:2]:
                if s["url"] not in [x["url"] for x in src]:
                    src.append({"url": s["url"], "type": s.get("type", "official"), "title": s.get("title", ""), "retrieved_on": s.get("retrieved_on")})
        u = GovernmentUpdate.objects.create(
            title_en=title_en, title_ar=title_ar, body_en=finding, body_ar="", authority=authority, reference_no=reference, update_type=utype, severity=severity, status="draft",
            is_public=False, confidence="medium" if any(x["type"] == "official" for x in src) else "low", sources=src, origin="research",
            needs_verification=["Confirm the rule, the effective date and the exact documents with the authority before publishing.", "Write or review the Arabic text.",
                                "Choose the audience and the client deadline, then check the impact preview."])
        for slug in slugs:
            service = Service.objects.filter(slug=slug).first()
            if service is not None:
                UpdateServiceChange.objects.create(update=u, service=service, blocks_progress=False)
        created += 1
    return {"created": created, "existing": existing}
