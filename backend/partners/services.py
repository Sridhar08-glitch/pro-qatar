from __future__ import annotations

from .models import Partner, Referral


def attach_referral(code: str, company=None, individual=None) -> Referral | None:
    """Link a newly signed-up client to the partner that referred them."""
    partner = Partner.objects.filter(code__iexact=code).exclude(status="paused").first()
    if partner is None:
        return None
    if company is not None:
        company.referred_by = partner
        company.save(update_fields=["referred_by"])
    if individual is not None:
        individual.referred_by = partner
        individual.save(update_fields=["referred_by"])
    if partner.status == "invited":
        partner.status = "active"
        partner.save(update_fields=["status"])
    return Referral.objects.create(partner=partner, company=company, individual=individual, status="signed_up",
                                   lead_name=(company.name if company else individual.name))


def record_commission(invoice) -> None:
    """When a referred client pays an invoice, accrue the partner's commission on OUR fee lines (never on government fees)."""
    from decimal import ROUND_HALF_UP, Decimal

    from .models import Commission, Referral

    owner = invoice.company or invoice.individual
    partner = getattr(owner, "referred_by", None)
    if partner is None or partner.status == "paused" or Commission.objects.filter(invoice=invoice).exists():
        return
    base = sum(l.amount_minor for l in invoice.lines.all() if l.kind in ("service_fee", "delivery", "discount"))
    amount = int((Decimal(max(base, 0)) * partner.commission_pct / 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    if amount <= 0:
        return
    referral = Referral.objects.filter(partner=partner, company=invoice.company, individual=invoice.individual).first()
    if referral and referral.status != "converted":
        from django.utils import timezone

        referral.status, referral.converted_at = "converted", timezone.now()
        referral.save(update_fields=["status", "converted_at"])
    Commission.objects.create(partner=partner, referral=referral, invoice=invoice, amount_minor=amount)
