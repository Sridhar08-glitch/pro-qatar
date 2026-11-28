"""Catalogue rules: versioned requirements, quotes and the price estimator."""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from typing import Iterable

from django.db import transaction
from django.utils.translation import gettext as _

from core.errors import APIError
from core.utils import today

from django.conf import settings
from django.utils import timezone

from .models import CONFIDENCE_RANK, Bundle, DocumentType, GovFee, Service, ServiceRequirement, ServiceSource, ServiceVersion

BULK_DISCOUNT_MIN_QTY = 3
BULK_DISCOUNT_PCT = 10


def pct_of(amount_minor: int, pct: int | float | Decimal) -> int:
    return int((Decimal(amount_minor) * Decimal(str(pct)) / Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


# ------------------------------------------------------------------------------ versions
def version_on(service: Service, on: dt.date | None = None) -> ServiceVersion:
    """The requirement version in force on a date: highest number with effective_from <= date (voided versions skipped)."""
    on = on or today()
    version = (service.versions.filter(effective_from__lte=on, superseded=False).order_by("-number").first())
    if version is None:  # before the first version: fall back to the oldest one
        version = service.versions.order_by("number").first()
    if version is None:
        raise APIError("no_version", _("This service has no requirement version."), 500)
    return version


def latest_version(service: Service) -> ServiceVersion:
    return service.versions.filter(superseded=False).order_by("-number").first() or service.versions.order_by("-number").first()


def requirements_of(version: ServiceVersion) -> list[ServiceRequirement]:
    return list(version.requirements.select_related("document_type").order_by("sort", "id"))


def fee_status_of(version: ServiceVersion) -> str:
    if version.fee_minor is None:
        return "unset"
    return "demo" if version.fee_is_demo else "set"


def sync_current_version(service: Service, on: dt.date | None = None) -> ServiceVersion:
    """Refresh the denormalised columns on Service from the version effective on ``on``."""
    version = version_on(service, on)
    fields = dict(fee_minor=version.fee_minor, fee_status=fee_status_of(version), gov_fee_estimate_minor=version.gov_fee_estimate_minor, price_status=version.price_status,
                  duration_status=version.duration_status, days_min=version.days_min, days_max=version.days_max, current_version=version.number)
    Service.objects.filter(pk=service.pk).update(**fields)
    for key, value in fields.items():
        setattr(service, key, value)
    return version


def recompute_version(version: ServiceVersion) -> ServiceVersion:
    """Derive ``price_status`` and the government fee estimate from the fee components.

    * verified   : every government component has an amount and was confirmed by staff
    * indicative : researched amounts with medium/high confidence, not yet confirmed by staff
    * to_confirm : a component has no amount, or confidence is low/unverified (never shown as a firm price)
    The estimate adds the components flagged ``included_in_estimate``; it stays null when it cannot be established.
    """
    gov = list(version.fees.filter(kind="gov"))
    priced = [f for f in gov if f.amount_minor is not None]
    rank = CONFIDENCE_RANK.get(version.confidence, 0)
    if gov and len(priced) == len(gov):
        status = "verified" if all(f.last_verified_at for f in gov) else ("indicative" if rank >= CONFIDENCE_RANK["medium"] else "to_confirm")
    elif not gov:
        status = "verified" if version.last_verified_at else ("indicative" if rank >= CONFIDENCE_RANK["medium"] else "to_confirm")
    else:
        status = "to_confirm"
    included = [f for f in priced if f.included_in_estimate]
    if status == "to_confirm":
        estimate = None
    elif not gov:
        estimate = 0
    else:
        estimate = sum(f.amount_minor for f in included) if included else None
    version.price_status, version.gov_fee_estimate_minor = status, estimate
    version.save(update_fields=["price_status", "gov_fee_estimate_minor"])
    if version.service.current_version == version.number:
        sync_current_version(version.service)
    return version


def stale_days() -> int:
    return int(getattr(settings, "FACT_STALE_DAYS", 90))


def is_stale(verified_at) -> bool:
    return bool(verified_at and verified_at < timezone.now() - dt.timedelta(days=stale_days()))


def sync_all_versions() -> int:
    """Run daily (or on publish): move services onto versions that became effective."""
    changed = 0
    for service in Service.objects.all():
        before = service.current_version
        sync_current_version(service)
        changed += int(before != service.current_version)
    return changed


@transaction.atomic
def create_version(
    service: Service,
    *,
    effective_from: dt.date | None = None,
    fee_minor: int | None = None,
    gov_fee_estimate_minor: int | None = None,
    days_min: int | None = None,
    days_max: int | None = None,
    extra_step: dict | None = None,
    add_documents: Iterable[dict] = (),
    remove_documents: Iterable[str] = (),
    set_documents: Iterable[dict] | None = None,
    change_note_en: str = "",
    change_note_ar: str = "",
    source_update=None,
    user=None,
) -> ServiceVersion:
    """Create a NEW version from the latest one; earlier versions are never modified.

    ``add_documents`` items: ``{"document_type": code, "required": bool, "instructions_en", "instructions_ar", "template_file"}``.
    ``set_documents`` replaces the whole requirement list (used by the staff catalogue editor).
    """
    base = latest_version(service)
    effective_from = effective_from or today()
    number = (service.versions.order_by("-number").values_list("number", flat=True).first() or 0) + 1
    version = ServiceVersion.objects.create(
        service=service, number=number, effective_from=effective_from,
        fee_minor=base.fee_minor if fee_minor is None else fee_minor,
        gov_fee_estimate_minor=base.gov_fee_estimate_minor if gov_fee_estimate_minor is None else gov_fee_estimate_minor,
        days_min=base.days_min if days_min is None else days_min,
        days_max=base.days_max if days_max is None else days_max,
        extra_steps=list(base.extra_steps) + ([extra_step] if extra_step else []),
        change_note_en=change_note_en, change_note_ar=change_note_ar, source_update=source_update, created_by=user,
        duration_status="research" if (days_min is not None or days_max is not None) else base.duration_status,
        validity=base.validity, processing_official=base.processing_official, channel=base.channel, applicant=base.applicant,
        steps=base.steps, conditions=base.conditions, late_penalty=base.late_penalty, confidence=base.confidence,
        confidence_reason=base.confidence_reason, needs_verification=base.needs_verification,
        fee_is_demo=base.fee_is_demo and fee_minor is None,
    )
    if gov_fee_estimate_minor is not None:
        # an update announced a new government fee: one component, flagged for staff verification against the circular
        GovFee.objects.create(version=version, kind="gov", label_en="Government fee (per official update)", label_ar="الرسم الحكومي (حسب التحديث الرسمي)",
                              amount_minor=gov_fee_estimate_minor, unit="per application", confidence="medium", included_in_estimate=True)
        GovFee.objects.bulk_create([GovFee(version=version, kind="third", label_en=f.label_en, label_ar=f.label_ar, amount_minor=f.amount_minor, unit=f.unit,
                                           conditions=f.conditions, notes=f.notes, source=f.source, confidence=f.confidence, sort=f.sort)
                                    for f in base.fees.filter(kind="third")])
    else:
        GovFee.objects.bulk_create([GovFee(version=version, kind=f.kind, label_en=f.label_en, label_ar=f.label_ar, amount_minor=f.amount_minor,
                                           unit=f.unit, conditions=f.conditions, notes=f.notes, source=f.source, confidence=f.confidence,
                                           included_in_estimate=f.included_in_estimate, last_verified_at=f.last_verified_at,
                                           verified_by=f.verified_by, verification_note=f.verification_note, sort=f.sort)
                                    for f in base.fees.all()])
    recompute_version(version)
    if set_documents is not None:
        reqs = []
    else:
        reqs = [
            {"document_type": r.document_type.code, "required": r.required, "instructions_en": r.instructions_en,
             "instructions_ar": r.instructions_ar, "template_file": r.template_file_id, "sort": r.sort,
             "name_en": r.name_en, "name_ar": r.name_ar, "source": r.source_id, "confidence": r.confidence,
             "last_verified_at": r.last_verified_at, "verified_by": r.verified_by_id, "verification_note": r.verification_note}
            for r in requirements_of(base)
        ]
        removed = set(remove_documents)
        reqs = [r for r in reqs if r["document_type"] not in removed]
    entries = list(set_documents) if set_documents is not None else list(add_documents)
    codes = {r["document_type"]: i for i, r in enumerate(reqs)}
    for doc in entries:
        item = {"required": True, "instructions_en": "", "instructions_ar": "", "template_file": None, "sort": 100 + len(reqs), **doc}
        if item["document_type"] in codes:
            reqs[codes[item["document_type"]]] = item
        else:
            codes[item["document_type"]] = len(reqs)
            reqs.append(item)
    types = {t.code: t for t in DocumentType.objects.filter(code__in=[r["document_type"] for r in reqs])}
    for i, r in enumerate(reqs):
        if r["document_type"] not in types:
            raise APIError("unknown_document_type", _("Unknown document type: %(code)s") % {"code": r["document_type"]}, 400)
        ServiceRequirement.objects.create(
            version=version, document_type=types[r["document_type"]], required=r["required"], instructions_en=r["instructions_en"],
            instructions_ar=r["instructions_ar"], template_file_id=r.get("template_file"), sort=i,
            name_en=r.get("name_en", ""), name_ar=r.get("name_ar", ""), source_id=r.get("source"), confidence=r.get("confidence", "unverified"),
            last_verified_at=r.get("last_verified_at"), verified_by_id=r.get("verified_by"), verification_note=r.get("verification_note", ""),
        )
    if effective_from <= today():
        sync_current_version(service)
    return version


def void_version(version: ServiceVersion) -> None:
    """Withdrawing/superseding an update voids its versions (history is kept, resolution skips them)."""
    version.superseded = True
    version.save(update_fields=["superseded"])
    sync_current_version(version.service)


# ------------------------------------------------------------------------------ pricing
@dataclass
class Quote:
    lines: list[dict] = field(default_factory=list)
    fee_minor: int = 0
    gov_fee_minor: int = 0
    discount_minor: int = 0
    gov_fee_to_confirm: bool = False  # at least one government fee is not firm yet
    fee_to_confirm: bool = False  # at least one of OUR fees has not been set by the company

    @property
    def total_minor(self) -> int:
        return self.fee_minor + self.gov_fee_minor - self.discount_minor

    def as_dict(self) -> dict:
        return {"lines": self.lines, "fee_minor": self.fee_minor, "gov_fee_minor": self.gov_fee_minor, "discount_minor": self.discount_minor,
                "total_minor": self.total_minor, "currency": "QAR", "indicative": True,
                "gov_fee_to_confirm": self.gov_fee_to_confirm, "fee_to_confirm": self.fee_to_confirm,
                "note_en": "Indicative estimate. Government fees are charged at cost, with receipts.",
                "note_ar": "تقدير استرشادي. تُسدَّد الرسوم الحكومية بالتكلفة الفعلية مع الإيصالات."}


def is_per_subject(version: ServiceVersion) -> bool:
    """Services that need personal documents are priced per employee/person."""
    return version.requirements.filter(document_type__scope="person").exists()


def quote_service(service: Service, quantity: int = 1, on: dt.date | None = None, version: ServiceVersion | None = None) -> Quote:
    version = version or version_on(service, on)
    qty = max(1, quantity) if is_per_subject(version) else 1
    our = (version.fee_minor or 0) * qty
    gov = (version.gov_fee_estimate_minor or 0) * qty
    discount = pct_of(our, BULK_DISCOUNT_PCT) if qty >= BULK_DISCOUNT_MIN_QTY else 0
    q = Quote(fee_minor=our, gov_fee_minor=gov, discount_minor=discount, gov_fee_to_confirm=version.price_status == "to_confirm",
              fee_to_confirm=version.fee_minor is None)
    q.lines.append({"service": service.slug, "name": {"en": service.name_en, "ar": service.name_ar}, "quantity": qty,
                    "unit_fee_minor": version.fee_minor, "fee_minor": our if version.fee_minor is not None else None, "gov_fee_minor": gov, "version": version.number,
                    "price_status": version.price_status, "fee_status": fee_status_of(version),
                    "bundle_discount_minor": 0, "volume_discount_minor": discount})
    return q


def quote_bundle(bundle: Bundle, quantity: int = 1, on: dt.date | None = None) -> Quote:
    q = Quote()
    for item in bundle.items.select_related("service"):
        version = version_on(item.service, on)
        qty = max(1, quantity) if (is_per_subject(version) and bundle.slug == "fleet") else 1
        q.fee_minor += (version.fee_minor or 0) * qty
        q.gov_fee_minor += (version.gov_fee_estimate_minor or 0) * qty
        q.gov_fee_to_confirm = q.gov_fee_to_confirm or version.price_status == "to_confirm"
        q.fee_to_confirm = q.fee_to_confirm or version.fee_minor is None
        q.lines.append({"service": item.service.slug, "name": {"en": item.service.name_en, "ar": item.service.name_ar}, "quantity": qty,
                        "unit_fee_minor": version.fee_minor, "fee_minor": version.fee_minor * qty if version.fee_minor is not None else None,
                        "gov_fee_minor": (version.gov_fee_estimate_minor or 0) * qty, "version": version.number,
                        "price_status": version.price_status, "fee_status": fee_status_of(version),
                        "bundle_discount_minor": 0, "volume_discount_minor": 0})
    q.discount_minor = pct_of(q.fee_minor, bundle.discount_pct)
    return q


def estimate(items: list[dict], employees: int = 1, on: dt.date | None = None) -> dict:
    """Price estimator: ``items`` are ``{"service": slug}`` or ``{"bundle": slug}`` with optional ``quantity``."""
    total = Quote()
    parts = []
    for item in items:
        qty = int(item.get("quantity") or employees or 1)
        if item.get("bundle"):
            bundle = Bundle.objects.filter(slug=item["bundle"], active=True).first()
            if bundle is None:
                raise APIError("unknown_bundle", _("Unknown bundle."), 400, {"bundle": [item["bundle"]]})
            q = quote_bundle(bundle, qty, on)
            label = {"en": bundle.name_en, "ar": bundle.name_ar}
        else:
            service = Service.objects.filter(slug=item.get("service"), active=True).first()
            if service is None:
                raise APIError("unknown_service", _("Unknown service."), 400, {"service": [str(item.get("service"))]})
            q = quote_service(service, qty, on)
            label = {"en": service.name_en, "ar": service.name_ar}
        total.fee_minor += q.fee_minor
        total.gov_fee_minor += q.gov_fee_minor
        total.discount_minor += q.discount_minor
        total.gov_fee_to_confirm = total.gov_fee_to_confirm or q.gov_fee_to_confirm
        total.fee_to_confirm = total.fee_to_confirm or q.fee_to_confirm
        parts.append({"item": label, "fee_minor": q.fee_minor, "gov_fee_minor": q.gov_fee_minor, "discount_minor": q.discount_minor,
                      "total_minor": q.total_minor, "lines": q.lines})
    data = total.as_dict()
    data["lines"] = parts
    data["employees"] = employees
    return data


def bundle_days(bundle: Bundle) -> tuple[int, int]:
    return bundle.days_min, bundle.days_max
