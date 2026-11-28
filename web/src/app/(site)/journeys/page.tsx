import type { Metadata } from "next";
import { JourneysSection } from "@/features/site/JourneysSection";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("journeys", "/journeys");
}

export default async function Page() {
  const catalogue = await loadCatalogue();
  return (
    <section className="sec" id="journeys">
      <JourneysSection initial={catalogue} standalone />
    </section>
  );
}
