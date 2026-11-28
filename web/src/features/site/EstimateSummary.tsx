"use client";
import { useLocale, useTranslations } from "next-intl";
import { formatMoney } from "@/lib/format";
import type { PriceStatus } from "@/lib/api/types";
import type { Locale } from "@/lib/i18n/config";
import type { EstimateResult } from "./api";
import { aggregateChip } from "./lib";
import { FeeStatusChip } from "./parts";

function statusesOf(est: EstimateResult): PriceStatus[] {
  const out: PriceStatus[] = [];
  for (const l of est.lines) for (const x of l.lines ?? []) if (x.price_status === "verified" || x.price_status === "indicative" || x.price_status === "to_confirm") out.push(x.price_status);
  if (est.gov_fee_to_confirm) out.push("to_confirm");
  return out;
}

/**
 * Our fee and the government fee at cost, always separate, straight from POST /public/estimate/. Amounts that the catalogue cannot
 * confirm are never presented as firm: the government line carries its status chip and a "to be confirmed" note, an own fee that
 * is not set says "Request a quote", and the total is then labelled "From".
 */
export function EstimateSummaryLines({ est, compact }: { est: EstimateResult; compact?: boolean }) {
  const t = useTranslations("site.estimate");
  const locale = useLocale() as Locale;
  const M = (n: number) => formatMoney(n, locale);
  const partial = est.fee_to_confirm || est.gov_fee_to_confirm;
  const chip = aggregateChip(statusesOf(est));
  const demo = est.lines.some((l) => (l.lines ?? []).some((x) => x.fee_status === "demo"));
  return (
    <>
      <dl className="est-lines">
        <div>
          <dt>
            {t("ourFees")}
            {demo ? <span className="chip warn plain demo-fee">{t("demoFees")}</span> : null}
          </dt>
          <dd className="num">{est.fee_to_confirm ? (est.fee_minor ? `${t("from")} ${M(est.fee_minor)} + ${t("quote")}` : t("quote")) : M(est.fee_minor)}</dd>
        </div>
        {est.discount_minor > 0 ? (
          <div className="sv">
            <dt>{t("savings")}</dt>
            <dd className="num">-{M(est.discount_minor)}</dd>
          </div>
        ) : null}
        <div>
          <dt>
            {t("govFees")} <FeeStatusChip kind={chip} />
          </dt>
          <dd className="num">{est.gov_fee_to_confirm ? (est.gov_fee_minor ? `${t("from")} ${M(est.gov_fee_minor)}` : t("toConfirm")) : M(est.gov_fee_minor)}</dd>
        </div>
      </dl>
      <div className="est-total">
        <span>{partial ? t("totalFrom") : t("total")}</span>
        <b className="num">{partial && est.total_minor === 0 ? t("toConfirm") : `${partial ? `${t("from")} ` : ""}${M(est.total_minor)}`}</b>
      </div>
      {partial ? <p className="tiny muted">{t("partialNote")}</p> : null}
      {compact ? null : <p className="tiny muted">{t("note")}</p>}
    </>
  );
}
