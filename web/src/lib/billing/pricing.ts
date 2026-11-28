import type { Invoice, PriceStatus, Service } from "@/lib/api/types";

export type NotPayableReason = "quote" | "gov_to_confirm" | null;

export interface PricingState {
  /** True when every amount is firm enough to pay online. */
  payable: boolean;
  reason: NotPayableReason;
  /** Status of the government fee (from the service: only "verified" is firm). */
  govStatus: PriceStatus;
  /** The total is an estimate (the government fee is not verified). */
  estimate: boolean;
}

/**
 * Interprets an invoice together with its service: government fees are at cost, so a fee that is not verified makes the total an
 * estimate; a missing own fee means "request a quote"; a government fee to be confirmed means there is no firm total.
 */
export function pricingOf(invoice: Invoice, service: Pick<Service, "gov_fee"> | undefined): PricingState {
  const hasOur = invoice.lines.some((l) => l.kind === "service_fee");
  const hasGov = invoice.lines.some((l) => l.kind === "gov_fee");
  const govStatus: PriceStatus = service?.gov_fee.status ?? (hasGov ? "indicative" : "to_confirm");
  const reason: NotPayableReason = !hasOur ? "quote" : govStatus === "to_confirm" || !hasGov ? "gov_to_confirm" : null;
  return { payable: reason === null && invoice.status === "unpaid", reason, govStatus, estimate: govStatus !== "verified" };
}

/** Pre-request estimate from the catalogue (before an invoice exists). Returns null parts when unknown. */
export function estimateService(service: Service): { ourMinor: number | null; govMinor: number | null; govStatus: PriceStatus; totalMinor: number | null } {
  const govStatus = service.gov_fee.status;
  const gov = govStatus === "to_confirm" ? null : service.gov_fee.estimate_minor;
  const our = service.our_fee.amount_minor;
  return { ourMinor: our, govMinor: gov, govStatus, totalMinor: our !== null && gov !== null ? our + gov : null };
}
