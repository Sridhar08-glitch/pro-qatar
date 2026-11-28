"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { Bundle, CataloguePayload } from "@/lib/api/types";
import { formatMoney, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useSiteCatalogue } from "./hooks";
import { aggregateChip, packUnit } from "./lib";
import { AuthChip, Chevron, FeeStatusChip, OurFeeText, SecHead } from "./parts";
import { useQuote } from "./quote";

function PackDetail({ b, catalogue }: { b: Bundle; catalogue: CataloguePayload }) {
  const t = useTranslations("site.packs");
  const ts = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const quote = useQuote();
  const M = (n: number) => formatMoney(n, locale);
  const N = (n: number) => formatNumber(n, locale);
  const items = b.items.map((id) => catalogue.services.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  const unit = packUnit(b.id);
  const est = b.estimate;
  const sumSeparately = items.every((s) => s.our_fee.amount_minor !== null) ? items.reduce((n, s) => n + (s.our_fee.amount_minor ?? 0), 0) : null;
  const on = quote.hasPack(b.id);
  const chip = aggregateChip(items.map((s) => s.gov_fee.status));
  const days = b.days.min !== null && b.days.max !== null ? t("days", { min: N(b.days.min), max: N(b.days.max) }) : null;
  return (
    <div className="bun-detail card" id="bunDetail" role="tabpanel">
      <div className="bd-head">
        <span className="bun-ic lg">
          <Icon name={b.icon} size={26} />
        </span>
        <div>
          <h3>{pick(b.name, locale)}</h3>
          <p className="muted">{[unit === "emp" ? t("perEmployee") : unit === "veh" ? t("perVehicle") : t("wholeJob"), days].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="bd-cols">
        <ol className="tl">
          {items.map((s, i) => (
            <li key={s.id}>
              <i>{N(i + 1)}</i>
              <div className="grow">
                <b>{pick(s.name, locale)}</b>
                <small>
                  <AuthChip code={s.authority.code} />
                </small>
              </div>
              <span className="num tl-fee">
                <OurFeeText service={s} />
              </span>
              <Link className="mini" href={`/services/${encodeURIComponent(s.id)}`} aria-label={`${ts("fullDetails")}: ${pick(s.name, locale)}`}>
                <Chevron />
              </Link>
            </li>
          ))}
        </ol>
        <div className="bd-sum">
          <dl>
            {sumSeparately !== null && est && est.discount_minor > 0 ? (
              <div>
                <dt>{t("separately")}</dt>
                <dd className="strike num">{M(sumSeparately)}</dd>
              </div>
            ) : null}
            {est && est.discount_minor > 0 ? (
              <div>
                <dt>{t("saving")}</dt>
                <dd className="save num">-{M(est.discount_minor)}</dd>
              </div>
            ) : null}
            <div className="big">
              <dt>{est && est.discount_minor > 0 ? t("packPrice") : t("ourFee")}</dt>
              <dd className="num">{items.some((s) => s.our_fee.status === "demo") ? <span className="chip warn plain demo-fee">{ts("demoFeeShort")}</span> : null}{!est || est.fee_to_confirm ? (est && est.fee_minor ? `${t("from")} ${M(est.fee_minor)} + ${t("quote")}` : t("quote")) : M(est.fee_minor)}</dd>
            </div>
            <div>
              <dt>{t("govFees")}</dt>
              <dd>
                {est && est.gov_fee_minor ? `${est.gov_fee_to_confirm ? `${t("from")} ` : ""}${M(est.gov_fee_minor)} ` : `${t("toConfirm")} `}
                <FeeStatusChip kind={est?.gov_fee_to_confirm ? "tbc" : chip} />
              </dd>
            </div>
          </dl>
          <div className="bd-track">
            <small>{t("oneTracker")}</small>
            <div className="seg-bar" aria-hidden="true">
              {items.map((s) => (
                <i key={s.id} title={pick(s.name, locale)} />
              ))}
            </div>
          </div>
          <div className="row wrap">
            <button className={`btn ${on ? "ghost on" : "primary"}`} type="button" onClick={() => quote.togglePack(b.id)} aria-pressed={on}>
              <Icon name={on ? "check" : "plus"} size={16} />
              {on ? t("inQuote") : t("addToQuote")}
            </button>
            <button className="btn ghost" type="button" onClick={() => quote.openQuote({ bun: b.id })}>
              {t("requestPack")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Section 5: ready-made packs (GET /catalogue/bundles/) with their services, pack estimate and add to quote. */
export function PacksSection({ initial, standalone }: { initial: CataloguePayload | null; standalone?: boolean }) {
  const t = useTranslations("site.packs");
  const locale = useLocale() as Locale;
  const N = (n: number) => formatNumber(n, locale);
  const { catalogue, isPending } = useSiteCatalogue(initial);
  const packs = (catalogue?.bundles ?? []).filter((b) => b.active);
  const [sel, setSel] = useState<string | null>(null);
  const current = packs.find((b) => b.id === (sel ?? packs[0]?.id));
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      {catalogue && packs.length === 0 ? (
        <div className="empty big">
          <Icon name="briefcase" size={34} />
          <b>{t("noneTitle")}</b>
          <p>{t("noneText")}</p>
        </div>
      ) : (
        <div className="bun-layout rv">
          <div className="bun-tabs" role="tablist" aria-label={t("tabs")}>
            {packs.map((b) => {
              const count = b.items.length;
              return (
                <button key={b.id} type="button" role="tab" className="bun-tab" aria-selected={current?.id === b.id} onClick={() => setSel(b.id)}>
                  <span className="bun-ic">
                    <Icon name={b.icon} size={20} />
                  </span>
                  <span className="grow">
                    <b>{pick(b.name, locale)}</b>
                    <small>{b.days.min !== null && b.days.max !== null ? t("tabMetaDays", { n: N(count), min: N(b.days.min), max: N(b.days.max) }) : t("tabMeta", { n: N(count) })}</small>
                  </span>
                  {b.discount_pct > 0 ? <span className="chip gold plain">-{N(b.discount_pct)}%</span> : null}
                </button>
              );
            })}
          </div>
          {current && catalogue ? <PackDetail b={current} catalogue={catalogue} /> : isPending ? <p className="muted">{t("loading")}</p> : null}
        </div>
      )}
    </div>
  );
}
