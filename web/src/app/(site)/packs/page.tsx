import type { Metadata } from "next";
import { PacksSection } from "@/features/site/PacksSection";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("packs", "/packs");
}

export default async function Page() {
  const catalogue = await loadCatalogue();
  return (
    <section className="sec" id="packs">
      <PacksSection initial={catalogue} standalone />
    </section>
  );
}
