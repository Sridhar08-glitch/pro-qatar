import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContactSection, SigninSection } from "@/features/site/ContactSection";
import { EstimatorSection } from "@/features/site/EstimatorSection";
import { FaqSection } from "@/features/site/FaqSection";
import { Hero } from "@/features/site/Hero";
import { HowSection, PlatformSection, RadarSection, TourSection } from "@/features/site/InfoSections";
import { JourneysSection } from "@/features/site/JourneysSection";
import { PacksSection } from "@/features/site/PacksSection";
import { PartnersSection } from "@/features/site/PartnersSection";
import { PricingSection } from "@/features/site/PricingSection";
import { ServicesExplorer } from "@/features/site/ServicesExplorer";
import { TrackWidget } from "@/features/site/TrackWidget";
import { TrustSection } from "@/features/site/TrustSection";
import { UpdatesSection } from "@/features/site/UpdatesSection";
import { jsonLd, pageMetadata } from "@/features/site/meta";
import { loadBusiness, loadCatalogue, loadPublicUpdates, siteOrigin } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("home", "/");
}

const Sec = ({ id, alt, children }: { id: string; alt?: boolean; children: React.ReactNode }) => (
  <section className={`sec${alt ? " alt" : ""}`} id={id}>
    {children}
  </section>
);

/** The landing page: the demo's 17 sections in order. Each one is also available as its own route. */
export default async function Page() {
  const [catalogue, updates, business] = await Promise.all([loadCatalogue(), loadPublicUpdates(), loadBusiness()]);
  const t = await getTranslations("site.meta");
  const org = business?.name
    ? {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: business.name.en,
        url: siteOrigin(),
        description: t("home"),
        ...(business.phone ? { telephone: business.phone } : {}),
        ...(business.email ? { email: business.email } : {}),
        ...(business.address ? { address: { "@type": "PostalAddress", streetAddress: business.address.en, addressCountry: "QA" } } : {}),
      }
    : null;
  return (
    <>
      {org ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(org) }} /> : null}
      <Hero initial={catalogue} />
      <Sec id="track">
        <TrackWidget />
      </Sec>
      <Sec id="updates" alt>
        <UpdatesSection initialUpdates={updates} initialCatalogue={catalogue} limit={6} />
      </Sec>
      <Sec id="services">
        <ServicesExplorer initial={catalogue} />
      </Sec>
      <Sec id="bundles" alt>
        <PacksSection initial={catalogue} />
      </Sec>
      <Sec id="journeys">
        <JourneysSection initial={catalogue} />
      </Sec>
      <Sec id="estimator" alt>
        <EstimatorSection initial={catalogue} />
      </Sec>
      <Sec id="platform">
        <PlatformSection />
      </Sec>
      <Sec id="radar" alt>
        <RadarSection />
      </Sec>
      <Sec id="tour">
        <TourSection initial={catalogue} />
      </Sec>
      <Sec id="how" alt>
        <HowSection />
      </Sec>
      <Sec id="plans">
        <PricingSection initial={catalogue} />
      </Sec>
      <Sec id="trust" alt>
        <TrustSection />
      </Sec>
      <Sec id="partners">
        <PartnersSection compact />
      </Sec>
      <Sec id="faq" alt>
        <FaqSection initial={catalogue} />
      </Sec>
      <Sec id="contact">
        <ContactSection initialBusiness={business} />
      </Sec>
      <Sec id="signin" alt>
        <SigninSection />
      </Sec>
    </>
  );
}
