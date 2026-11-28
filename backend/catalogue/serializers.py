"""Catalogue representations. Clients never see an unverified fee as a firm price (``price_status``)."""
from __future__ import annotations

from .models import Authority, Bundle, Category, DocumentType, Flow, GovFee, Service, ServiceRequirement, ServiceSource, ServiceVersion
from .services import is_stale, is_per_subject, requirements_of, version_on


def bi(obj, base: str) -> dict:
    return {"en": getattr(obj, f"{base}_en", "") or "", "ar": getattr(obj, f"{base}_ar", "") or ""}


def authority_dict(a: Authority) -> dict:
    return {"code": a.code, **bi(a, "name")}


def category_dict(c: Category) -> dict:
    return {"id": c.slug, "icon": c.icon, "name": bi(c, "name")}


def document_type_dict(t: DocumentType) -> dict:
    return {"code": t.code, "name": bi(t, "name"), "scope": t.scope, "accepted_types": t.accepted_list, "max_size_mb": t.max_size_mb,
            "has_expiry": t.has_expiry, "ocr_template": t.ocr_template, "renewal_service": t.renewal_service.slug if t.renewal_service_id else None,
            "active": t.active}


def source_dict(s: ServiceSource | None) -> dict | None:
    if s is None:
        return None
    return {"id": s.id, "url": s.url, "type": s.source_type, "title": s.title, "retrieved_on": s.retrieved_on, "language": s.language}


def _firm(version: ServiceVersion) -> bool:
    return version.price_status != "to_confirm"


def fee_dict(f: GovFee, version: ServiceVersion, staff: bool) -> dict:
    show = staff or _firm(version)
    data = {"id": f.id, "kind": f.kind, "label": {"en": f.label_en, "ar": f.label_ar or f.label_en},
            "amount_minor": f.amount_minor if show else None, "unit": f.unit, "conditions": f.conditions, "notes": f.notes,
            "to_be_confirmed": f.amount_minor is None or not show, "source": source_dict(f.source)}
    if staff:
        data.update(confidence=f.confidence, included_in_estimate=f.included_in_estimate, last_verified_at=f.last_verified_at,
                    verified_by=f.verified_by.full_name if f.verified_by_id else None, verification_note=f.verification_note, stale=is_stale(f.last_verified_at))
    return data


def requirement_dict(r: ServiceRequirement, staff: bool) -> dict:
    t = r.document_type
    name = {"en": r.name_en or t.name_en, "ar": r.name_ar or r.name_en or t.name_ar}
    data = {"id": r.id, "document_type": t.code, "name": name, "required": r.required, "scope": t.scope, "has_expiry": t.has_expiry,
            "accepted_types": t.accepted_list, "max_size_mb": t.max_size_mb,
            "instructions": {"en": r.instructions_en, "ar": r.instructions_ar}, "source": source_dict(r.source)}
    if staff:
        data.update(confidence=r.confidence, last_verified_at=r.last_verified_at, verification_note=r.verification_note,
                    verified_by=r.verified_by.full_name if r.verified_by_id else None, stale=is_stale(r.last_verified_at))
    return data


def service_summary(s: Service, staff: bool = False) -> dict:
    firm = s.price_status != "to_confirm"
    data = {
        "id": s.slug, "category": s.category.slug, "authority": authority_dict(s.authority), "co": s.co, "pe": s.pe, "popular": s.popular,
        "active": s.active, "flow": s.flow.key, "name": bi(s, "name"), "official_name": bi(s, "official_name"),
        "lifecycle_status": s.lifecycle_status, "merged_into": s.merged_into.slug if s.merged_into_id else None, "status_note": s.status_note,
        "our_fee": {"amount_minor": None if s.fee_status == "unset" else s.fee_minor, "status": s.fee_status,
                    "quote_required": s.fee_status == "unset"},
        "gov_fee": {"estimate_minor": s.gov_fee_estimate_minor if (firm or staff) else None, "status": s.price_status, "policy": "at_cost",
                    "to_be_confirmed": s.gov_fee_estimate_minor is None or not firm},
        "days": {"min": s.days_min, "max": s.days_max, "status": s.duration_status},
        "version": s.current_version,
    }
    return data


def service_detail(s: Service, version: ServiceVersion | None = None, staff: bool = False) -> dict:
    version = version or version_on(s)
    data = service_summary(s, staff)
    data["description"] = bi(s, "description")
    data["authority_current_name"] = s.authority_current_name
    data["per_subject"] = is_per_subject(version)
    data["stages"] = [{"n": st.number, "label": {"en": st.label_en, "ar": st.label_ar}} for st in s.flow.stages.all()]
    data["version_detail"] = {"number": version.number, "effective_from": version.effective_from, "superseded": version.superseded,
                              "change_note": {"en": version.change_note_en, "ar": version.change_note_ar},
                              "source_update": version.source_update_id, "extra_steps": version.extra_steps}
    data["documents"] = [requirement_dict(r, staff) for r in requirements_of(version)]
    fees = list(version.fees.select_related("source", "verified_by"))
    data["government_fees"] = [fee_dict(f, version, staff) for f in fees if f.kind == "gov"]
    data["third_party_fees"] = [fee_dict(f, version, staff) for f in fees if f.kind == "third"]
    data["validity"] = version.validity
    data["processing"] = {"official": version.processing_official, "typical_days": [version.days_min, version.days_max] if version.days_min is not None else None,
                          "status": version.duration_status}
    data["channel"] = version.channel
    data["applicant"] = version.applicant
    data["steps"] = version.steps
    data["conditions"] = version.conditions
    data["late_renewal_penalty"] = version.late_penalty
    data["sources"] = [source_dict(x) for x in s.sources.all()]
    data["price_note"] = {"en": "Government fees are charged at cost, with receipts. Amounts marked to be confirmed are not final.",
                          "ar": "تُسدَّد الرسوم الحكومية بالتكلفة الفعلية مع الإيصالات. المبالغ المعلّمة «قيد التأكيد» ليست نهائية."}
    if staff:
        data["verification"] = {"confidence": version.confidence, "confidence_reason": version.confidence_reason,
                                "needs_verification": version.needs_verification, "last_verified_at": version.last_verified_at,
                                "verified_by": version.verified_by.full_name if version.verified_by_id else None,
                                "stale": is_stale(version.last_verified_at)}
    return data


def bundle_dict(b: Bundle, with_totals: bool = True) -> dict:
    from .services import quote_bundle

    items = [i.service for i in b.items.select_related("service__category", "service__authority", "service__flow")]
    data = {"id": b.slug, "icon": b.icon, "name": bi(b, "name"), "discount_pct": b.discount_pct, "days": {"min": b.days_min, "max": b.days_max},
            "active": b.active, "items": [i.slug for i in items]}
    if with_totals:
        q = quote_bundle(b)
        data["estimate"] = {"fee_minor": q.fee_minor, "gov_fee_minor": q.gov_fee_minor, "discount_minor": q.discount_minor,
                            "total_minor": q.total_minor, "gov_fee_to_confirm": q.gov_fee_to_confirm, "fee_to_confirm": q.fee_to_confirm, "indicative": True}
    return data


def flow_dict(f: Flow) -> dict:
    return {"key": f.key, "rules": f.rules, "stages": [{"n": s.number, "label": {"en": s.label_en, "ar": s.label_ar}} for s in f.stages.all()]}
