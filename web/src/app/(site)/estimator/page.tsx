import type { Metadata } from "next";
import { EstimatorSection } from "@/features/site/EstimatorSection";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("estimator", "/estimator");
}

export default async function Page() {
  const catalogue = await loadCatalogue();
  return (
    <section className="sec" id="estimator">
      <EstimatorSection initial={catalogue} standalone />
    </section>
  );
}
