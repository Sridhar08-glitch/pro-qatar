import type { CataloguePayload, PriceStatus, Service } from "@/lib/api/types";
import { normalizeText } from "@/lib/catalogue/filter";
import { pick, type Locale } from "@/lib/i18n/config";

/** Class suffix of the `.fs` status chip: verified, indicative (researched, not confirmed) or tbc (to be confirmed). */
export type FeeChip = "verified" | "indicative" | "tbc";

export function chipOf(status: PriceStatus): FeeChip {
  return status === "verified" ? "verified" : status === "indicative" ? "indicative" : "tbc";
}
/** Worst status wins: any unconfirmed amount makes the whole group "to be confirmed"; all verified is verified; otherwise indicative. */
export function aggregateChip(list: PriceStatus[]): FeeChip {
  if (list.some((s) => s === "to_confirm")) return "tbc";
  if (list.length > 0 && list.every((s) => s === "verified")) return "verified";
  return "indicative";
}

/** Packs that are priced per employee or per vehicle (the number of employees/vehicles multiplies the pack). */
const PER_EMPLOYEE_PACKS = new Set(["hire", "renew-emp", "exit"]);
const PER_VEHICLE_PACKS = new Set(["fleet"]);
export function packUnit(id: string): "emp" | "veh" | "one" {
  return PER_EMPLOYEE_PACKS.has(id) ? "emp" : PER_VEHICLE_PACKS.has(id) ? "veh" : "one";
}
export function isVehicleService(id: string): boolean {
  return id.startsWith("veh-") || id === "fines" || id === "fleet-renew";
}

export type DurationFilter = "all" | "3" | "7" | "14" | "long" | "tbc";
export type SortMode = "popular" | "az" | "fast" | "fee";
export type AudienceFilter = "all" | "company" | "individual";
export interface SiteFilters {
  q: string;
  cat: string; // "all" | "popular" | category id
  aud: AudienceFilter;
  auth: string; // "all" | authority code
  dur: DurationFilter;
  pop: boolean;
  fav: boolean;
  sort: SortMode;
  view: "cards" | "az";
}
export const DEFAULT_SITE_FILTERS: SiteFilters = { q: "", cat: "all", aud: "all", auth: "all", dur: "all", pop: false, fav: false, sort: "popular", view: "cards" };

export function durationOk(s: Service, d: DurationFilter): boolean {
  const max = s.days.max;
  if (d === "all") return true;
  if (d === "tbc") return max === null;
  if (max === null) return false;
  if (d === "long") return max > 14;
  return max <= Number(d);
}

function haystack(s: Service, cat: CataloguePayload["categories"][number] | undefined): string {
  return normalizeText([s.name.en, s.name.ar, s.official_name?.en ?? "", s.official_name?.ar ?? "", s.id, s.authority.code, s.authority.en, s.authority.ar, cat?.name.en ?? "", cat?.name.ar ?? ""].join(" "));
}

/** Matches one service against the filters. `skipCat` is used to count services per category while the category filter is not applied. */
export function matchesSite(s: Service, f: SiteFilters, catalogue: CataloguePayload, favourites: ReadonlySet<string>, skipCat = false): boolean {
  if (!s.active) return false;
  if (!skipCat && f.cat !== "all" && f.cat !== "popular" && s.category !== f.cat) return false;
  if (!skipCat && f.cat === "popular" && !s.popular) return false;
  if (f.aud === "company" && !s.co) return false;
  if (f.aud === "individual" && !s.pe) return false;
  if (f.auth !== "all" && s.authority.code !== f.auth) return false;
  if (f.pop && !s.popular) return false;
  if (f.fav && !favourites.has(s.id)) return false;
  if (!durationOk(s, f.dur)) return false;
  const words = normalizeText(f.q).split(/\s+/).filter(Boolean);
  if (words.length) {
    const h = haystack(s, catalogue.categories.find((c) => c.id === s.category));
    if (!words.every((w) => h.includes(w))) return false;
  }
  return true;
}

export function filterSiteServices(catalogue: CataloguePayload, f: SiteFilters, locale: Locale, favourites: ReadonlySet<string>): Service[] {
  const list = catalogue.services.filter((s) => matchesSite(s, f, catalogue, favourites));
  const catIndex = (s: Service) => catalogue.categories.findIndex((c) => c.id === s.category);
  const byName = (a: Service, b: Service) => pick(a.name, locale).localeCompare(pick(b.name, locale), locale);
  const days = (s: Service) => s.days.max ?? Number.MAX_SAFE_INTEGER;
  const fee = (s: Service) => s.our_fee.amount_minor ?? Number.MAX_SAFE_INTEGER;
  const sort = f.view === "az" ? "az" : f.sort;
  if (sort === "az") list.sort(byName);
  else if (sort === "fast") list.sort((a, b) => days(a) - days(b) || byName(a, b));
  else if (sort === "fee") list.sort((a, b) => fee(a) - fee(b) || byName(a, b));
  else list.sort((a, b) => Number(b.popular) - Number(a.popular) || catIndex(a) - catIndex(b) || byName(a, b));
  return list;
}

/** First letter used for the A to Z jump list (Latin or Arabic; digits and symbols go under #). */
export function azLetter(name: string): string {
  const c = normalizeText(name).replace(/[^\p{L}\p{N}]/gu, "").charAt(0);
  if (!c) return "#";
  return /\p{N}/u.test(c) ? "#" : c.toUpperCase();
}

/** Most used authorities first: [code, count][] for the services that are active. */
export function authorityCounts(catalogue: CataloguePayload): [string, number][] {
  const n = new Map<string, number>();
  for (const s of catalogue.services) if (s.active) n.set(s.authority.code, (n.get(s.authority.code) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** A government update is "new" for a week after publication. */
export function isNewUpdate(publishedAt: string | null | undefined, now = Date.now()): boolean {
  if (!publishedAt) return false;
  const t = Date.parse(publishedAt);
  return Number.isFinite(t) && now - t <= 7 * 86_400_000 && now - t >= -86_400_000;
}

/** Business phone/WhatsApp to a wa.me link, or null when not configured. */
export function whatsappLink(whatsapp: string | null | undefined): string | null {
  const digits = (whatsapp ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}
