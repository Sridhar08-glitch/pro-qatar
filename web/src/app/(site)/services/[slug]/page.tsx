import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ServiceDetailView } from "@/features/site/ServiceDetailView";
import { jsonLd, pageMetadata } from "@/features/site/meta";
import { loadBusiness, loadCatalogue, loadServiceDetail, siteOrigin } from "@/features/site/server";
import { pick, type Locale } from "@/lib/i18n/config";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const s = await loadServiceDetail(slug);
  if (!s) return pageMetadata("services", `/services/${encodeURIComponent(slug)}`);
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site.meta");
  const name = pick(s.name, locale);
  const authority = locale === "ar" ? s.authority.ar : s.authority.en;
  return pageMetadata("services", `/services/${encodeURIComponent(slug)}`, { title: name, description: t("service", { name, authority }) });
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const [catalogue, service, business] = await Promise.all([loadCatalogue(), loadServiceDetail(slug), loadBusiness()]);
  // The API answered and the service is unknown (or retired): a real 404. When the API is unreachable the client component retries by itself.
  if (catalogue && !service && !catalogue.services.some((x) => x.id === slug && x.active)) notFound();
  const locale = (await getLocale()) as Locale;
  const ld = service
    ? {
        "@context": "https://schema.org",
        "@type": "Service",
        name: pick(service.name, locale),
        serviceType: pick(service.name, "en"),
        areaServed: { "@type": "Country", name: "Qatar" },
        url: `${siteOrigin()}/services/${encodeURIComponent(service.id)}`,
        ...(service.description && pick(service.description, locale) ? { description: pick(service.description, locale) } : {}),
        ...(business?.name ? { provider: { "@type": "Organization", name: pick(business.name, "en") } } : {}),
        // Only a real, set own fee is published as an offer; government fees are at cost and never an offer.
        ...(service.our_fee.status === "set" && service.our_fee.amount_minor !== null ? { offers: { "@type": "Offer", priceCurrency: "QAR", price: (service.our_fee.amount_minor / 100).toFixed(2) } } : {}),
      }
    : null;
  return (
    <>
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} /> : null}
      <section className="sec" id="service">
        <ServiceDetailView id={slug} initial={service} catalogue={catalogue} />
      </section>
    </>
  );
}
