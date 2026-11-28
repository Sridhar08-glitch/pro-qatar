import type { CataloguePayload, Service } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";

export type Audience = "all" | "company" | "individual";
export type SortKey = "popular" | "az" | "fastest";

export interface ServiceFilters {
  q: string;
  audience: Audience;
  category: string | null;
  authority: string | null;
  popularOnly: boolean;
  /** Maximum days (days.max); services with unknown duration are kept out when set. */
  maxDays: number | null;
  favouritesOnly: boolean;
  sort: SortKey;
}
export const DEFAULT_FILTERS: ServiceFilters = { q: "", audience: "all", category: null, authority: null, popularOnly: false, maxDays: null, favouritesOnly: false, sort: "popular" };

/** Lowercase, strip Arabic diacritics and normalise alef/ya/ta marbuta so Arabic search is forgiving. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[آأإ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

export function searchText(service: Service): string {
  return normalizeText([service.name.en, service.name.ar, service.official_name?.en ?? "", service.official_name?.ar ?? "", service.id, service.authority.code, service.authority.en, service.authority.ar].join(" "));
}

export function filterServices(catalogue: CataloguePayload, f: ServiceFilters, locale: Locale, favourites: ReadonlySet<string> = new Set()): Service[] {
  const words = normalizeText(f.q).split(/\s+/).filter(Boolean);
  const list = catalogue.services.filter((s) => {
    if (!s.active) return false;
    if (f.audience === "company" && !s.co) return false;
    if (f.audience === "individual" && !s.pe) return false;
    if (f.category && s.category !== f.category) return false;
    if (f.authority && s.authority.code !== f.authority) return false;
    if (f.popularOnly && !s.popular) return false;
    if (f.maxDays !== null && (s.days.max === null || s.days.max > f.maxDays)) return false;
    if (f.favouritesOnly && !favourites.has(s.id)) return false;
    if (words.length) {
      const hay = searchText(s);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const byName = (a: Service, b: Service) => pick(a.name, locale).localeCompare(pick(b.name, locale), locale);
  const days = (s: Service) => s.days.max ?? Number.MAX_SAFE_INTEGER;
  if (f.sort === "az") list.sort(byName);
  else if (f.sort === "fastest") list.sort((a, b) => days(a) - days(b) || byName(a, b));
  else list.sort((a, b) => Number(b.popular) - Number(a.popular) || byName(a, b));
  return list;
}

/** Group by category, keeping the catalogue category order. */
export function groupByCategory(catalogue: CataloguePayload, services: Service[]): { category: CataloguePayload["categories"][number]; services: Service[] }[] {
  return catalogue.categories.map((category) => ({ category, services: services.filter((s) => s.category === category.id) })).filter((g) => g.services.length > 0);
}

/** A to Z index letter (Latin first letter, or the Arabic first letter). */
export function indexLetter(name: string): string {
  const c = normalizeText(name).charAt(0).toUpperCase();
  return c || "#";
}
