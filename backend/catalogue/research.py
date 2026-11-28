"""Overlay the researched government data (research/*.json) on the catalogue structure.

Rules (see research/RESEARCH_BRIEF.md): never invent numbers (null stays null), keep provenance for
every fact, never touch anything staff already verified, and never take OUR service fee from research.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

from django.conf import settings
from django.utils.text import slugify

from .models import (Authority, Category, DocumentType, Flow, GovFee, Service, ServiceRequirement, ServiceSource, ServiceVersion)
from .services import recompute_version, sync_current_version

RESEARCH_DIR = Path(getattr(settings, "RESEARCH_DIR", Path(__file__).resolve().parent / "data" / "research"))
PENALTY_WORDS = re.compile(r"fine|penalt|late|express|urgent|replacement|lost|duplicate|optional", re.I)

# Services the research says are obsolete / discontinued (kept for history, inactive).
DISCONTINUED = {
    "noc": "Discontinued as a government service since Law 18 of 2020; the letter is employer-issued with no government fee.",
    "exit-permit": "Exit permits are no longer needed for almost all workers; kept only for history.",
}
MERGED = {"est-new": "cl-new", "est-renew": "cl-renew"}
MERGED_NOTE = {"en": "Normally issued or renewed automatically with the commercial licence on the MOCI Single Window.",
               "ar": "تصدر أو تجدَّد عادةً تلقائياً مع الرخصة التجارية عبر النافذة الواحدة لوزارة التجارة والصناعة."}
RENAMES = {
    "ejari": {"name_en": "Tenancy contract registration", "name_ar": "تسجيل عقد الإيجار", "authority": "MOM"},
}
AUTHORITY_RENAMES = {"GRSIA": ("General Retirement and Social Insurance Authority (now Daman)", "الهيئة العامة للتقاعد والتأمينات الاجتماعية (دمان حالياً)")}

# Services found by the research that the catalogue lacked. Only names/classification are defined here;
# every fact comes from the research file when it has one. Stub entries carry no fees or documents.
NEW_SERVICES = {
    "cl-home-business": dict(cat="licences", flow="company", co=1, pe=0, ar="رخصة المشروع المنزلي"),
    "ecommerce-licence": dict(cat="licences", flow="company", co=1, pe=0, ar="رخصة التجارة الإلكترونية", active=False),
    "cloud-kitchen": dict(cat="licences", flow="company", co=1, pe=0, ar="رخصة المطبخ السحابي"),
    "employer-incoming-worker-services": dict(cat="labour", flow="labour", co=1, pe=0, ar="خدمات صاحب العمل للعمال القادمين"),
    "hayya-visa": dict(cat="residence", flow="residence", co=1, pe=1, ar="تأشيرة حيّا الإلكترونية"),
    "moawen": dict(cat="labour", flow="labour", auth="MOL", co=0, pe=1, en="Domestic worker recruitment through Moawen", ar="استقدام العمالة المنزلية عبر منصة معاون"),
    "fast-track-visa": dict(cat="labour", flow="labour", auth="MOL", co=1, pe=0, en="Fast-track work visa approval for compliant establishments", ar="المسار السريع لاعتماد تأشيرات العمل للمنشآت الملتزمة"),
    "recruitment-office-licence": dict(cat="labour", flow="labour", auth="MOL", co=1, pe=0, en="Overseas recruitment office licence", ar="ترخيص مكتب استقدام"),
    "special-work-permit": dict(cat="labour", flow="labour", auth="MOL", co=0, pe=1, en="Special work permits (family-sponsored, GCC, permanent residents, investors)", ar="تصاريح العمل الخاصة"),
    "worker-notice-to-employer": dict(cat="labour", flow="labour", auth="MOL", co=1, pe=1, en="Worker's notice to employer (change of employer or leaving the country)", ar="إشعار العامل لصاحب العمل"),
    "establishment-ban": dict(cat="labour", flow="labour", auth="MOL", co=1, pe=0, en="Establishment ban inquiry and lifting", ar="الاستعلام عن إيقاف المنشأة ورفعه"),
    "pillar-two-registration": dict(cat="tax", flow="company", auth="GTA", co=1, pe=0, en="Pillar Two (global minimum tax) registration and notification", ar="تسجيل وإخطار الضريبة الدنيا العالمية (الركيزة الثانية)"),
    "contract-reporting": dict(cat="tax", flow="company", auth="GTA", co=1, pe=0, en="Contract reporting on Dhareeba (needed for withholding tax)", ar="الإبلاغ عن العقود عبر منصة ضريبة"),
    "xbrl-filing": dict(cat="tax", flow="company", auth="GTA", co=1, pe=0, en="XBRL submission of audited statements (planned)", ar="تقديم القوائم المالية بصيغة XBRL (مخطط)", active=False),
}
SKIPPED_NEW = {
    "single-window": "A platform, not a service (the channel of many services).",
    "penalty-waiver": "A time-limited initiative that ended on 31 Dec 2025.",
}


def _minor(amount) -> int | None:
    if amount is None:
        return None
    return int(round(float(amount) * 100))


def _date(value: str | None) -> dt.date | None:
    try:
        return dt.date.fromisoformat(value) if value else None
    except ValueError:
        return None


def _authority_code(raw: str | None) -> str:
    for part in re.split(r"[/ ]+", raw or ""):
        if part and Authority.objects.filter(code=part).exists():
            return part
    return "PRO"


def _load(directory: Path) -> tuple[dict[str, dict], dict[str, dict]]:
    services: dict[str, dict] = {}
    missing: dict[str, dict] = {}
    for path in sorted(directory.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for s in data.get("services", []):
            services[s["id"]] = {**s, "_category": data.get("category", path.stem)}
        for m in data.get("missing_services", []):
            missing[m["id"]] = {**m, "_category": data.get("category", path.stem), "_sources_index": data.get("sources_index", [])}
    return services, missing


def _doc_type_for(doc: dict, service_slug: str) -> DocumentType:
    key = doc.get("key") or ""
    existing = DocumentType.objects.filter(code=key).first()
    if existing is not None:
        return existing
    code = ("r-" + slugify(doc.get("name_en") or key))[:48].strip("-") or f"r-{service_slug}"
    obj, _ = DocumentType.objects.get_or_create(code=code, defaults={
        "name_en": doc.get("name_en") or key, "name_ar": doc.get("name_ar") or doc.get("name_en") or key, "scope": "any"})
    return obj


def _overlay_one(service: Service, entry: dict) -> None:
    version = service.versions.order_by("number").first()
    if version is None:
        version = ServiceVersion.objects.create(service=service, number=1, effective_from=dt.date(2020, 1, 1))
    fees_verified = version.fees.filter(last_verified_at__isnull=False).exists()
    docs_verified = version.requirements.filter(last_verified_at__isnull=False).exists()

    # sources (service level; refreshed by url)
    by_ref: dict[int, ServiceSource] = {}
    for src in entry.get("sources") or []:
        obj, _ = ServiceSource.objects.update_or_create(service=service, url=src["url"][:600], defaults={
            "source_type": src.get("type", "official") if src.get("type") in ("official", "secondary") else "secondary",
            "title": (src.get("title") or "")[:400], "retrieved_on": _date(src.get("retrieved_on")), "language": (src.get("language") or "")[:4],
            "ref_no": src.get("n")})
        by_ref[src.get("n")] = obj
    confidence = entry.get("confidence") if entry.get("confidence") in ("high", "medium", "low", "unverified") else "unverified"

    # service level
    names = entry.get("official_name") or {}
    service.official_name_en = (names.get("en") or "")[:300]
    service.official_name_ar = (names.get("ar") or "")[:300]
    status = entry.get("status")
    if status in ("active", "renamed", "merged", "online_only", "discontinued", "unclear"):
        service.lifecycle_status = status
    cur = entry.get("authority_current_name") or {}
    service.authority_current_name = (cur.get("en") or "")[:300]
    service.status_note = (entry.get("changes_vs_catalogue") or "")[:500]
    service.save()

    # version level provenance
    pt = entry.get("processing_time") or {}
    typical = pt.get("typical_days")
    version.validity = (entry.get("validity") or "")[:200]
    version.processing_official = (pt.get("official") or "")[:300]
    version.channel = (entry.get("channel") or "")[:200]
    version.applicant = (entry.get("applicant") or "")[:60]
    version.steps = entry.get("steps") or []
    version.conditions = entry.get("conditions_and_exceptions") or []
    version.late_penalty = entry.get("penalties_for_late_renewal") or ""
    version.confidence = confidence
    version.confidence_reason = entry.get("confidence_reason") or ""
    version.needs_verification = entry.get("needs_human_verification") or []
    if isinstance(typical, list) and len(typical) == 2:
        version.days_min, version.days_max, version.duration_status = int(typical[0]), int(typical[1]), "research"
    else:
        version.days_min = version.days_max = None
        version.duration_status = "to_confirm"
    version.save()

    if not fees_verified:
        version.fees.all().delete()
        first_included = False
        for i, fee in enumerate(entry.get("government_fees") or []):
            amount = _minor(fee.get("amount_qar"))
            include = (not first_included and amount is not None and not PENALTY_WORDS.search(fee.get("label") or ""))
            first_included = first_included or include
            GovFee.objects.create(version=version, kind="gov", label_en=(fee.get("label") or "")[:300], amount_minor=amount, unit=(fee.get("unit") or "")[:80],
                                  conditions=fee.get("conditions") or "", source=by_ref.get(fee.get("source")), confidence=confidence,
                                  included_in_estimate=include, sort=i)
        for i, fee in enumerate(entry.get("third_party_fees") or []):
            GovFee.objects.create(version=version, kind="third", label_en=(fee.get("label") or "")[:300], amount_minor=_minor(fee.get("amount_qar")),
                                  notes=fee.get("notes") or "", source=by_ref.get(fee.get("source")), confidence=confidence, sort=i)
    recompute_version(version)

    docs = entry.get("required_documents") or []
    if docs and not docs_verified:
        version.requirements.all().delete()
        seen: set[int] = set()
        for i, doc in enumerate(docs):
            dtype = _doc_type_for(doc, service.slug)
            if dtype.id in seen:
                continue
            seen.add(dtype.id)
            differs = (doc.get("name_en") or "") and doc["name_en"].strip().lower() != dtype.name_en.strip().lower()
            ServiceRequirement.objects.create(
                version=version, document_type=dtype, required=bool(doc.get("mandatory", True)), instructions_en=(doc.get("notes") or "")[:400],
                name_en=(doc.get("name_en") or "")[:300] if differs else "", name_ar=(doc.get("name_ar") or "")[:300] if differs else "",
                source=by_ref.get(doc.get("source")), confidence=confidence, sort=i)
    elif not docs and not docs_verified:
        # research found none: keep the catalogue sample list but make sure staff see it needs checking
        notes = list(version.needs_verification)
        flag = "Required documents come from the catalogue sample, not from research."
        if flag not in notes:
            version.needs_verification = notes + [flag]
            version.save(update_fields=["needs_verification"])
    sync_current_version(service)


def apply_research(directory: Path | None = None) -> dict:
    """Idempotent overlay. Returns counters for the seed report."""
    directory = Path(directory) if directory else RESEARCH_DIR
    stats = {"overlaid": 0, "created": 0, "inactive": 0, "skipped": 0}
    if not directory.exists():
        return stats
    entries, missing = _load(directory)

    for code, (en, ar) in AUTHORITY_RENAMES.items():
        Authority.objects.filter(code=code).update(name_en=en, name_ar=ar)

    for slug, rename in RENAMES.items():
        Service.objects.filter(slug=slug).update(name_en=rename["name_en"], name_ar=rename["name_ar"],
                                                 authority=Authority.objects.get(code=rename["authority"]), lifecycle_status="renamed")

    for slug, entry in entries.items():
        service = Service.objects.filter(slug=slug).first()
        if service is None:
            stats["skipped"] += 1
            continue
        _overlay_one(service, entry)
        stats["overlaid"] += 1

    # catalogue corrections
    for slug, note in DISCONTINUED.items():
        Service.objects.filter(slug=slug).update(active=False, lifecycle_status="discontinued", status_note=note)
    for slug, target in MERGED.items():
        Service.objects.filter(slug=slug).update(merged_into=Service.objects.filter(slug=target).first(), lifecycle_status="merged",
                                                 status_note=f"{MERGED_NOTE['en']} | {MERGED_NOTE['ar']}")

    # new services
    for slug, spec in NEW_SERVICES.items():
        entry = missing.get(slug)
        if entry is None:
            continue
        names = entry.get("official_name") or {}
        service, created = Service.objects.get_or_create(slug=slug, defaults={
            "category": Category.objects.get(slug=spec["cat"]), "authority": Authority.objects.get(code=spec.get("auth") or _authority_code(entry.get("authority"))),
            "flow": Flow.objects.get(key=spec["flow"]), "co": bool(spec["co"]), "pe": bool(spec["pe"]),
            "name_en": spec.get("en") or (names.get("en") or slug), "name_ar": spec["ar"], "sort": 1000 + Service.objects.count(),
            "active": spec.get("active", True), "fee_status": "unset"})
        if created:
            stats["created"] += 1
            ServiceVersion.objects.create(service=service, number=1, effective_from=dt.date(2020, 1, 1))
        if not spec.get("active", True):
            stats["inactive"] += 1
            Service.objects.filter(pk=service.pk).update(active=False)
        if entry.get("government_fees") is not None and "required_documents" in entry:
            _overlay_one(service, entry)
        else:  # stub: only a note from the research; nothing about fees or documents is known
            version = service.versions.first()
            version.confidence = "unverified"
            version.confidence_reason = "Found by research but no fee, document or duration data was collected."
            version.needs_verification = [entry.get("note") or "Collect the official fee, documents and process for this service."]
            version.save()
            idx = {x["n"]: x for x in entry.get("_sources_index", [])}
            src = idx.get(entry.get("source"))
            if src:
                ServiceSource.objects.update_or_create(service=service, url=src["url"][:600], defaults={
                    "source_type": src.get("type") if src.get("type") in ("official", "secondary") else "secondary",
                    "title": (src.get("title") or "")[:400], "retrieved_on": _date(src.get("retrieved_on")),
                    "language": (src.get("language") or "")[:4], "ref_no": src.get("n")})
            recompute_version(version)
            sync_current_version(service)
        service.refresh_from_db()
        if not service.status_note and entry.get("note"):
            service.status_note = entry["note"][:500]
            service.save(update_fields=["status_note"])
    stats["skipped_new"] = len(SKIPPED_NEW)
    return stats
