import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, filterServices, groupByCategory, normalizeText } from "@/lib/catalogue/filter";
import { buildCatalogue } from "@/mocks/backend";
import { estimateService, pricingOf } from "@/lib/billing/pricing";
import type { Invoice, InvoiceLine } from "@/lib/api/types";

const cat = buildCatalogue();

describe("catalogue fixture (contract shape)", () => {
  it("has the full base catalogue: 102 services, 10 categories, 7 bundles", () => {
    expect(cat.services).toHaveLength(102);
    expect(cat.categories).toHaveLength(10);
    expect(cat.bundles).toHaveLength(7);
  });
  it("covers every government fee status so the UI can be exercised", () => {
    expect(new Set(cat.services.map((s) => s.gov_fee.status))).toEqual(new Set(["verified", "indicative", "to_confirm"]));
  });
  it("never returns a number for a to_confirm government fee, and has services without our own fee", () => {
    for (const s of cat.services.filter((x) => x.gov_fee.status === "to_confirm")) expect(s.gov_fee.estimate_minor).toBeNull();
    expect(cat.services.some((s) => s.our_fee.quote_required && s.our_fee.amount_minor === null)).toBe(true);
  });
});

describe("filterServices", () => {
  it("filters by audience (co / pe flags)", () => {
    const ind = filterServices(cat, { ...DEFAULT_FILTERS, audience: "individual" }, "en");
    expect(ind.length).toBeGreaterThan(5);
    expect(ind.every((s) => s.pe)).toBe(true);
  });
  it("searches English, Arabic and ids", () => {
    expect(filterServices(cat, { ...DEFAULT_FILTERS, q: "residence permit" }, "en").length).toBeGreaterThan(0);
    expect(filterServices(cat, { ...DEFAULT_FILTERS, q: "تجديد" }, "ar").length).toBeGreaterThan(0);
    expect(filterServices(cat, { ...DEFAULT_FILTERS, q: "rp-renew" }, "en").map((s) => s.id)).toContain("rp-renew");
  });
  it("combines category, authority, popularity, duration and favourites", () => {
    const r = filterServices(cat, { ...DEFAULT_FILTERS, category: "residence", authority: "MOI", maxDays: 5 }, "en");
    expect(r.every((s) => s.category === "residence" && s.authority.code === "MOI" && (s.days.max ?? 99) <= 5)).toBe(true);
    const fav = filterServices(cat, { ...DEFAULT_FILTERS, favouritesOnly: true }, "en", new Set(["rp-renew"]));
    expect(fav.map((s) => s.id)).toEqual(["rp-renew"]);
  });
  it("keeps services with an unknown duration out of a duration filter", () => {
    const r = filterServices(cat, { ...DEFAULT_FILTERS, maxDays: 30 }, "en");
    expect(r.every((s) => s.days.max !== null)).toBe(true);
  });
  it("sorts A to Z and fastest", () => {
    const az = filterServices(cat, { ...DEFAULT_FILTERS, sort: "az" }, "en").map((s) => s.name.en);
    expect([...az].sort((a, b) => a.localeCompare(b, "en"))).toEqual(az);
    const fast = filterServices(cat, { ...DEFAULT_FILTERS, sort: "fastest" }, "en");
    expect(fast[0]!.days.max ?? 999).toBeLessThanOrEqual(fast[fast.length - 1]!.days.max ?? 999);
  });
  it("groups by category in catalogue order", () => {
    const g = groupByCategory(cat, filterServices(cat, DEFAULT_FILTERS, "en"));
    expect(g.map((x) => x.category.id)).toEqual(cat.categories.map((c) => c.id).filter((id) => g.some((x) => x.category.id === id)));
  });
  it("normalises Arabic text", () => {
    expect(normalizeText("إقامة")).toBe(normalizeText("اقامه"));
  });
});

const line = (kind: InvoiceLine["kind"], amount: number): InvoiceLine => ({ id: amount, kind, description: { en: "x", ar: "x" }, quantity: 1, unit_minor: amount, amount_minor: amount, authority: null, gov_paid_minor: null, receipt_url: null, at_cost: kind === "gov_fee" });
const inv = (lines: InvoiceLine[]): Invoice => ({ number: "INV-1", status: "unpaid", currency: "QAR", issued_on: "2026-11-26", due_date: "2026-12-03", paid_at: null, request: "PQ-1", fee_minor: 0, gov_fee_minor: 0, discount_minor: 0, total_minor: 0, lines, payments: [] });
const gov = (status: "verified" | "indicative" | "to_confirm") => ({ gov_fee: { estimate_minor: 1, status, policy: "at_cost" as const, to_be_confirmed: status === "to_confirm" } });

describe("pricing rules", () => {
  it("is payable when our fee exists and the government fee is verified", () => {
    expect(pricingOf(inv([line("service_fee", 1), line("gov_fee", 1)]), gov("verified"))).toMatchObject({ payable: true, estimate: false });
  });
  it("marks an indicative government fee as an estimate but still payable", () => {
    const p = pricingOf(inv([line("service_fee", 1), line("gov_fee", 1)]), gov("indicative"));
    expect(p).toMatchObject({ payable: true, estimate: true });
  });
  it("blocks payment when the fee is to be confirmed or our fee is missing", () => {
    expect(pricingOf(inv([line("service_fee", 1)]), gov("to_confirm"))).toMatchObject({ payable: false, reason: "gov_to_confirm" });
    expect(pricingOf(inv([line("gov_fee", 1)]), gov("verified"))).toMatchObject({ payable: false, reason: "quote" });
  });
  it("gives no firm total for a service with unknown parts", () => {
    const s = cat.services.find((x) => x.gov_fee.status === "to_confirm")!;
    expect(estimateService(s).totalMinor).toBeNull();
  });
});
