import type { MetadataRoute } from "next";
import { loadCatalogue, siteOrigin } from "@/features/site/server";

export const dynamic = "force-dynamic";

const PAGES = ["", "/services", "/packs", "/journeys", "/estimator", "/track", "/updates", "/pricing", "/trust", "/partners", "/faq", "/contact"];

/** Public pages plus one URL per active service. The private areas (/company, /me, /staff) are never listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const catalogue = await loadCatalogue();
  const services = (catalogue?.services ?? []).filter((s) => s.active).map((s) => ({ url: `${origin}/services/${encodeURIComponent(s.id)}`, changeFrequency: "weekly" as const, priority: 0.6 }));
  return [...PAGES.map((p) => ({ url: `${origin}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })), ...services];
}
