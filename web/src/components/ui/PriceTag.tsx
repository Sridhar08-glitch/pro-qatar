"use client";
import { useLocale, useTranslations } from "next-intl";
import type { PriceStatus } from "@/lib/api/types";
import { formatDate, formatMoney } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { Badge } from "./Badge";
import s from "./PriceTag.module.css";

export interface PriceTagProps {
  amountMinor: number | null | undefined;
  /** Defaults to "indicative" when the API gives no provenance (older payloads). */
  status?: PriceStatus;
  lastVerifiedAt?: string | null;
  sourceUrl?: string | null;
  /** Prefix such as "from". */
  from?: boolean;
  /** Hide the status badge (the status is still available to assistive tech). */
  compact?: boolean;
}

/**
 * Shows a price together with its provenance. Rules:
 * - verified: the amount plus "Verified on <date>" and a link to the official source.
 * - indicative: the amount marked "Indicative" (approximate sign), never presented as firm.
 * - to_confirm: no figure at all, "To be confirmed".
 * An amount whose status is not "verified" is never rendered as a firm price.
 */
export function PriceTag({ amountMinor, status = "indicative", lastVerifiedAt, sourceUrl, from, compact }: PriceTagProps) {
  const t = useTranslations("price");
  const locale = useLocale() as Locale;
  const showAmount = status !== "to_confirm" && typeof amountMinor === "number";
  const badge =
    status === "verified" ? (
      <Badge tone="ok" icon="check-circle">
        {lastVerifiedAt ? t("verifiedOn", { date: formatDate(lastVerifiedAt, locale) }) : t("verified")}
      </Badge>
    ) : status === "indicative" ? (
      <Badge tone="gold" dot={false}>
        {t("indicative")}
      </Badge>
    ) : (
      <Badge tone="warn" dot={false}>
        {t("toConfirm")}
      </Badge>
    );
  return (
    <span className={s.price} data-price-status={status}>
      <span className={s.row}>
        {showAmount ? (
          <span className={s.amt}>
            {status === "indicative" ? <span aria-hidden="true">≈ </span> : null}
            {from ? `${t("from")} ` : ""}
            {formatMoney(amountMinor as number, locale)}
          </span>
        ) : (
          <span className={s.tbc}>{t("toConfirmLong")}</span>
        )}
        {!showAmount || !compact ? badge : <span className="sr-only">{status === "indicative" ? t("indicative") : t("verified")}</span>}
      </span>
      {sourceUrl ? (
        <span className={s.meta}>
          <a className={s.src} href={sourceUrl} target="_blank" rel="noopener noreferrer">
            {t("officialSource")}
          </a>
        </span>
      ) : null}
    </span>
  );
}
