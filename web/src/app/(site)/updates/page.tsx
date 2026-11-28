import type { Metadata } from "next";
import { UpdatesSection } from "@/features/site/UpdatesSection";
import { pageMetadata } from "@/features/site/meta";
import { loadCatalogue, loadPublicUpdates } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("updates", "/updates");
}

export default async function Page() {
  const [catalogue, updates] = await Promise.all([loadCatalogue(), loadPublicUpdates()]);
  return (
    <section className="sec" id="updates">
      <UpdatesSection initialUpdates={updates} initialCatalogue={catalogue} standalone />
    </section>
  );
}
