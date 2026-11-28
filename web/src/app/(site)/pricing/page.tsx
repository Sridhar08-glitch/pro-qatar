import type { Metadata } from "next";
import { PricingSection } from "@/features/site/PricingSection";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("pricing", "/pricing");
}

export default async function Page() {
  const catalogue = await loadCatalogue();
  return (
    <section className="sec" id="pricing">
      <PricingSection initial={catalogue} standalone />
    </section>
  );
}
