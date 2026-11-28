import type { Metadata } from "next";
import { ServicesExplorer } from "@/features/site/ServicesExplorer";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";
import type { SiteFilters } from "@/features/site/lib";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("services", "/services");
}

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const aud = one(sp.aud);
  const initialFilters: Partial<SiteFilters> = {
    ...(one(sp.cat) ? { cat: one(sp.cat) as string } : {}),
    ...(aud === "company" || aud === "individual" ? { aud } : {}),
    ...(one(sp.q) ? { q: one(sp.q) as string } : {}),
    ...(one(sp.auth) ? { auth: one(sp.auth) as string } : {}),
  };
  const catalogue = await loadCatalogue();
  return (
    <section className="sec" id="services">
      <ServicesExplorer initial={catalogue} initialFilters={initialFilters} standalone />
    </section>
  );
}
