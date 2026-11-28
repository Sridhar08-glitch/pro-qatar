import type { Metadata } from "next";
import { TrustSection } from "@/features/site/TrustSection";
import { pageMetadata } from "@/features/site/meta";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("trust", "/trust");
}

export default function Page() {
  return (
    <section className="sec" id="trust">
      <TrustSection standalone />
    </section>
  );
}
