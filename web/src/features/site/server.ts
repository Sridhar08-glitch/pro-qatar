import "server-only";
/**
 * Server-side loaders for the public website (SEO, first paint). Every loader returns null when the API cannot be reached:
 * the client components then fetch the same data themselves, so a slow or absent backend never breaks a page.
 * In mock mode the in-process mock is used (development and tests only, see mockAllowed()).
 */
import { apiMode } from "@/lib/api/client";
import { results } from "@/lib/api/mappers";
import { fromWireBusiness, type WireBusiness } from "@/lib/api/endpoints/system";
import type { Authority, Bundle, CataloguePayload, Category, DocumentType, Flow, Lifecycles, Page, Service, BusinessProfile } from "@/lib/api/types";
import { mockAllowed } from "@/lib/auth/server";
import type { PublicUpdate, ServiceDetailExtra } from "./api";

const REVALIDATE = 120;

async function get<T>(path: string, query: Record<string, string> = {}): Promise<T | null> {
  // `next build` renders every route once to detect static ones; the API is usually not running then, so skip the call quietly (no noisy ECONNREFUSED).
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  try {
    if (apiMode() === "mock") {
      if (!mockAllowed()) return null;
      const { handleMock } = await import("@/mocks/backend");
      const res = await handleMock({ method: "GET", path, query: new URLSearchParams(query), token: null });
      return res.status < 300 ? (res.body as T) : null;
    }
    const base = (process.env.API_URL_SERVER ?? process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8300/api/v1").replace(/\/$/, "");
    const qs = new URLSearchParams(query).toString();
    const res = await fetch(`${base}${path}${qs ? `?${qs}` : ""}`, { headers: { Accept: "application/json" }, next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(10000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch (e) {
    console.error("site loader failed", path, e instanceof Error ? e.message : e);
    return null;
  }
}

export async function loadCatalogue(): Promise<CataloguePayload | null> {
  const [authorities, categories, services, bundles, lifecycles, documentTypes, flows] = await Promise.all([
    get<Authority[] | Page<Authority>>("/catalogue/authorities/"),
    get<Category[] | Page<Category>>("/catalogue/categories/"),
    get<Page<Service> | Service[]>("/catalogue/services/", { page_size: "200" }),
    get<Bundle[] | Page<Bundle>>("/catalogue/bundles/"),
    get<Lifecycles>("/catalogue/lifecycles/"),
    get<DocumentType[] | Page<DocumentType>>("/catalogue/document-types/"),
    get<Flow[] | Page<Flow>>("/catalogue/flows/"),
  ]);
  if (!services || !categories || !lifecycles) return null;
  return {
    authorities: authorities ? results(authorities) : [],
    categories: results(categories),
    services: results(services),
    bundles: bundles ? results(bundles) : [],
    lifecycles,
    document_types: documentTypes ? results(documentTypes) : [],
    flows: flows ? results(flows) : [],
  };
}

export async function loadServiceDetail(id: string): Promise<(Service & ServiceDetailExtra) | null> {
  return get<Service & ServiceDetailExtra>(`/catalogue/services/${encodeURIComponent(id)}/`);
}

export async function loadBusiness(): Promise<BusinessProfile | null> {
  const w = await get<WireBusiness>("/public/business/");
  return w ? fromWireBusiness(w) : null;
}

export async function loadPublicUpdates(): Promise<PublicUpdate[] | null> {
  const p = await get<Page<PublicUpdate> | PublicUpdate[]>("/public/updates/");
  return p ? results(p) : null;
}

/** Absolute site origin for canonical URLs, Open Graph and the sitemap. */
export function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3300").replace(/\/$/, "");
}
