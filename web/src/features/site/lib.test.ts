import { describe, expect, it } from "vitest";
import { buildCatalogue } from "@/mocks/backend";
import type { CataloguePayload, Service } from "@/lib/api/types";
import { DEFAULT_SITE_FILTERS, aggregateChip, authorityCounts, azLetter, chipOf, durationOk, filterSiteServices, isNewUpdate, isVehicleService, matchesSite, packUnit, whatsappLink } from "./lib";

const cat: CataloguePayload = buildCatalogue();
const none = new Set<string>();
const run = (p: Partial<typeof DEFAULT_SITE_FILTERS>, favs: Set<string> = none, locale: "en" | "ar" = "en") => filterSiteServices(cat, { ...DEFAULT_SITE_FILTERS, ...p }, locale, favs);

describe("site service filters", () => {
  it("lists every active service by default, popular first", () => {
    const all = run({});
    expect(all.length).toBe(cat.services.filter((s) => s.active).length);
    const firstNonPopular = all.findIndex((s) => !s.popular);
    expect(all.slice(0, firstNonPopular).every((s) => s.popular)).toBe(true);
    expect(all.slice(firstNonPopular).some((s) => s.popular)).toBe(false);
  });
  it("filters by audience, category, popular pseudo category and authority", () => {
    expect(run({ aud: "company" }).every((s) => s.co)).toBe(true);
    expect(run({ aud: "individual" }).every((s) => s.pe)).toBe(true);
    const c = cat.categories[1]!.id;
    expect(run({ cat: c }).every((s) => s.category === c)).toBe(true);
    expect(run({ cat: "popular" }).every((s) => s.popular)).toBe(true);
    const code = cat.services[0]!.authority.code;
    expect(run({ auth: code }).every((s) => s.authority.code === code)).toBe(true);
  });
  it("searches names in English and Arabic ignoring diacritics, alef forms and ta marbuta", () => {
    const s = cat.services.find((x) => /[ء-ي]/.test(x.name.ar))!;
    expect(run({ q: s.name.en.split(" ")[0]! }).some((x) => x.id === s.id)).toBe(true);
    const arWord = s.name.ar.split(" ")[0]!;
    expect(run({ q: arWord }, none, "ar").some((x) => x.id === s.id)).toBe(true);
    expect(run({ q: "zzzzqqqq" })).toEqual([]);
    // every word must match
    expect(run({ q: `${s.name.en.split(" ")[0]} zzzzqqqq` })).toEqual([]);
  });
  it("duration filter: unknown durations only match 'to be confirmed'", () => {
    const unknown = cat.services.find((s) => s.days.max === null)!;
    const known = cat.services.find((s) => s.days.max !== null && s.days.max <= 3);
    expect(durationOk(unknown, "tbc")).toBe(true);
    expect(durationOk(unknown, "7")).toBe(false);
    expect(durationOk(unknown, "long")).toBe(false);
    if (known) {
      expect(durationOk(known, "3")).toBe(true);
      expect(durationOk(known, "tbc")).toBe(false);
    }
    expect(run({ dur: "7" }).every((s) => s.days.max !== null && s.days.max <= 7)).toBe(true);
  });
  it("saved filter keeps only favourites", () => {
    const ids = new Set([cat.services[2]!.id, cat.services[5]!.id]);
    expect(run({ fav: true }, ids).map((s) => s.id).sort()).toEqual([...ids].sort());
  });
  it("sorts by lowest fee with unset fees last, and by fastest with unknown time last", () => {
    const byFee = run({ sort: "fee" });
    const fees = byFee.map((s) => s.our_fee.amount_minor);
    const firstNull = fees.indexOf(null);
    expect(firstNull).toBeGreaterThan(0);
    expect(fees.slice(firstNull).every((f) => f === null)).toBe(true);
    const known = fees.slice(0, firstNull) as number[];
    expect([...known].sort((a, b) => a - b)).toEqual(known);
    const fast = run({ sort: "fast" }).map((s) => s.days.max);
    const nullAt = fast.indexOf(null);
    expect(fast.slice(nullAt).every((d) => d === null)).toBe(true);
  });
  it("A to Z view is alphabetical", () => {
    const names = run({ view: "az" }).map((s) => s.name.en);
    expect([...names].sort((a, b) => a.localeCompare(b, "en"))).toEqual(names);
  });
  it("counting services per category ignores the category filter (rail counts)", () => {
    const f = { ...DEFAULT_SITE_FILTERS, cat: cat.categories[0]!.id };
    const other: Service = cat.services.find((s) => s.category !== f.cat)!;
    expect(matchesSite(other, f, cat, none)).toBe(false);
    expect(matchesSite(other, f, cat, none, true)).toBe(true);
  });
  it("groups letters for the A to Z jump list", () => {
    expect(azLetter("Health card renewal")).toBe("H");
    expect(azLetter("تجديد البطاقة")).toBe("ت");
    expect(azLetter("123 service")).toBe("#");
    expect(azLetter("")).toBe("#");
  });
  it("counts authorities, most used first", () => {
    const c = authorityCounts(cat);
    expect(c.length).toBeGreaterThan(3);
    for (let i = 1; i < c.length; i++) expect(c[i - 1]![1]).toBeGreaterThanOrEqual(c[i]![1]);
  });
});

describe("price honesty helpers", () => {
  it("maps API status to the chip", () => {
    expect(chipOf("verified")).toBe("verified");
    expect(chipOf("indicative")).toBe("indicative");
    expect(chipOf("to_confirm")).toBe("tbc");
  });
  it("aggregates worst first: any to_confirm wins, all verified is verified", () => {
    expect(aggregateChip(["verified", "verified"])).toBe("verified");
    expect(aggregateChip(["verified", "indicative"])).toBe("indicative");
    expect(aggregateChip(["verified", "to_confirm", "indicative"])).toBe("tbc");
    expect(aggregateChip([])).toBe("indicative");
  });
  it("knows which packs and services are priced per employee or per vehicle", () => {
    expect(packUnit("hire")).toBe("emp");
    expect(packUnit("fleet")).toBe("veh");
    expect(packUnit("launch")).toBe("one");
    expect(isVehicleService("veh-renew")).toBe(true);
    expect(isVehicleService("work-visa")).toBe(false);
  });
});

describe("small helpers", () => {
  it("a government update is new for a week", () => {
    const now = Date.parse("2026-06-10T00:00:00Z");
    expect(isNewUpdate("2026-06-05T00:00:00Z", now)).toBe(true);
    expect(isNewUpdate("2026-05-01T00:00:00Z", now)).toBe(false);
    expect(isNewUpdate(null, now)).toBe(false);
  });
  it("builds a WhatsApp link only from a configured number", () => {
    expect(whatsappLink("+974 5500 0000")).toBe("https://wa.me/97455000000");
    expect(whatsappLink(null)).toBeNull();
    expect(whatsappLink("")).toBeNull();
    expect(whatsappLink("123")).toBeNull();
  });
});
