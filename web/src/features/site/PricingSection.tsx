"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useSiteCatalogue } from "./hooks";
import { Arrow, FeeStatusChip, GovFeeText, OurFeeText, SecHead } from "./parts";
import { chipOf } from "./lib";
import { useQuote } from "./quote";

/**
 * Section 12 (plans) rebuilt from what the API really supports: there is no plan or subscription price in the backend, so this page
 * explains how fees work and shows the live numbers of the catalogue (own fee published or "Request a quote", government fee status).
 */
export function PricingSection({ initial, standalone }: { initial: CataloguePayload | null; standalone?: boolean }) {
  const t = useTranslations("site.pricing");
  const locale = useLocale() as Locale;
  const quote = useQuote();
  const { catalogue } = useSiteCatalogue(initial);
  const N = (n: number) => formatNumber(n, locale);
  const active = (catalogue?.services ?? []).filter((s) => s.active);
  const withFee = active.filter((s) => s.our_fee.amount_minor !== null && s.our_fee.status === "set").length;
  const gov = { verified: 0, indicative: 0, tbc: 0 };
  for (const s of active) gov[chipOf(s.gov_fee.status)] += 1;
  const examples = active.filter((s) => s.popular).slice(0, 6);
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} center eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <div className="plan-grid">
        <article className="plan card rv">
          <h3>{t("ourFeeTitle")}</h3>
          <div className="plan-price">
            <b className="num">{catalogue ? `${N(withFee)}/${N(active.length)}` : "-"}</b>
            <small>{t("ourFeeCount")}</small>
          </div>
          <ul className="ticks">
            {(["our1", "our2", "our3"] as const).map((k) => (
              <li key={k}>
                <Icon name="check-circle" size={18} />
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
          <Link className="btn ghost lg" href="/services">
            {t("browse")}
          </Link>
        </article>
        <article className="plan card pop rv">
          <span className="plan-flag">{t("alwaysSeparate")}</span>
          <h3>{t("govTitle")}</h3>
          <div className="plan-price">
            <b className="num">{t("atCost")}</b>
            <small>{t("withReceipt")}</small>
          </div>
          <ul className="ticks">
            <li>
              <FeeStatusChip kind="verified" />
              <span>{catalogue ? t("govVerified", { n: N(gov.verified) }) : t("govVerifiedPlain")}</span>
            </li>
            <li>
              <FeeStatusChip kind="indicative" />
              <span>{catalogue ? t("govIndicative", { n: N(gov.indicative) }) : t("govIndicativePlain")}</span>
            </li>
            <li>
              <FeeStatusChip kind="tbc" />
              <span>{catalogue ? t("govTbc", { n: N(gov.tbc) }) : t("govTbcPlain")}</span>
            </li>
          </ul>
          <Link className="btn primary lg" href="/estimator">
            {t("estimate")}
          </Link>
        </article>
        <article className="plan card rv">
          <h3>{t("retainerTitle")}</h3>
          <div className="plan-price">
            <b className="num">{t("custom")}</b>
            <small>{t("retainerSub")}</small>
          </div>
          <ul className="ticks">
            {(["ret1", "ret2", "ret3"] as const).map((k) => (
              <li key={k}>
                <Icon name="check-circle" size={18} />
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
          <button className="btn ghost lg" type="button" onClick={() => quote.openQuote({ note: t("retainerNote") })}>
            {t("talk")}
          </button>
        </article>
      </div>
      {examples.length ? (
        <section className="rv pr-examples" aria-labelledby="pr-ex">
          <h3 id="pr-ex">{t("examplesTitle")}</h3>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("colService")}</th>
                  <th>{t("colOur")}</th>
                  <th>{t("colGov")}</th>
                </tr>
              </thead>
              <tbody>
                {examples.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/services/${encodeURIComponent(s.id)}`}>{pick(s.name, locale)}</Link>
                    </td>
                    <td>
                      <OurFeeText service={s} />
                    </td>
                    <td>
                      <GovFeeText service={s} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <p className="note center">
        <Icon name="alert" size={14} /> {t("note")}
      </p>
      <div className="center-row">
        <Link className="link-arrow" href="/packs">
          {t("seePacks")}
          <Arrow />
        </Link>
      </div>
    </div>
  );
}
