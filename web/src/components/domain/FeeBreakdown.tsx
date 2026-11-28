"use client";
import { useLocale, useTranslations } from "next-intl";
import { PriceTag } from "@/components/ui/PriceTag";
import { Badge } from "@/components/ui/Badge";
import type { InvoiceLine, PriceStatus } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import s from "./FeeBreakdown.module.css";

export interface FeeBreakdownProps {
  lines: InvoiceLine[];
  /** Status of the government fee (the service's gov_fee.status). */
  govStatus: PriceStatus;
  govSourceUrl?: string | null;
  govVerifiedAt?: string | null;
}

/**
 * Transparent fees: "Our fee" and "Government fee (at cost)" on separate lines, the government line with its price status and official
 * source. A total is only shown as firm when the government fee is verified; otherwise it is labelled an estimate, and when an amount
 * is missing no total is shown at all.
 */
export function FeeBreakdown({ lines, govStatus, govSourceUrl, govVerifiedAt }: FeeBreakdownProps) {
  const t = useTranslations("fees");
  const locale = useLocale() as Locale;
  const hasOur = lines.some((l) => l.kind === "service_fee");
  const hasGov = lines.some((l) => l.kind === "gov_fee");
  const missing = !hasOur || govStatus === "to_confirm" || !hasGov;
  const total = lines.reduce((n, l) => n + (l.kind === "discount" ? -Math.abs(l.amount_minor) : l.amount_minor), 0);
  return (
    <div className={s.box} role="group" aria-label={t("title")}>
      {!hasOur ? (
        <div className={s.row}>
          <div className={s.label}>
            <b>{t("ourFee")}</b>
          </div>
          <span className={s.quote}>{t("requestQuote")}</span>
        </div>
      ) : null}
      {lines.map((l) => (
        <div key={l.id} className={s.row}>
          <div className={s.label}>
            <b>{pick(l.description, locale)}</b>
            {l.kind === "gov_fee" ? <small>{t("atCost")}</small> : null}
          </div>
          {l.kind === "gov_fee" ? (
            <PriceTag amountMinor={govStatus === "to_confirm" ? null : l.amount_minor} status={govStatus} lastVerifiedAt={govVerifiedAt} sourceUrl={govSourceUrl} />
          ) : (
            <span className={s.amt}>
              {l.kind === "discount" ? "-" : ""}
              {formatMoney(Math.abs(l.amount_minor), locale)}
            </span>
          )}
        </div>
      ))}
      {!hasGov && hasOur ? (
        <div className={s.row}>
          <div className={s.label}>
            <b>{t("govFee")}</b>
            <small>{t("atCost")}</small>
          </div>
          <Badge tone="warn" dot={false}>
            {t("toConfirm")}
          </Badge>
        </div>
      ) : null}
      <div className={`${s.row} ${s.total}`}>
        <span>{missing ? t("totalUnknown") : govStatus === "verified" ? t("total") : t("estimatedTotal")}</span>
        {missing ? <span className={s.quote}>{!hasOur ? t("requestQuote") : t("toConfirm")}</span> : <span className={s.amt}>{formatMoney(total, locale)}</span>}
      </div>
      {!missing && govStatus !== "verified" ? <div className={s.note}>{t("estimateNote")}</div> : null}
    </div>
  );
}
