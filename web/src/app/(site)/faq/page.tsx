import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FaqSection } from "@/features/site/FaqSection";
import { FAQ_KEYS } from "@/features/site/faqKeys";
import { jsonLd, pageMetadata } from "@/features/site/meta";
import { loadCatalogue } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("faq", "/faq");
}

export default async function Page() {
  const catalogue = await loadCatalogue();
  const t = await getTranslations("site.faq");
  const n = catalogue ? String(catalogue.services.filter((s) => s.active).length) : "";
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_KEYS.map((k) => ({
      "@type": "Question",
      name: t(`${k}.q`),
      acceptedAnswer: { "@type": "Answer", text: k === "missing" ? (catalogue ? t("missing.aCount", { n }) : t("missing.a")) : t(`${k}.a`) },
    })),
  };
  return (
    <section className="sec" id="faq">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <FaqSection initial={catalogue} standalone />
    </section>
  );
}
