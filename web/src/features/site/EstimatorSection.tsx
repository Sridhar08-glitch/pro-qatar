"use client";
import { useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload } from "@/lib/api/types";
import { normalizeText } from "@/lib/catalogue/filter";
import { formatMoney, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { EstimateSummaryLines } from "./EstimateSummary";
import { useEstimate, useSiteCatalogue } from "./hooks";
import { packUnit } from "./lib";
import { OurFeeText, SecHead, WhatsAppButton } from "./parts";
import { useQuote } from "./quote";

/** Section 7: price estimator. Packs, services, number of employees and vehicles; the estimate is computed by POST /public/estimate/. */
export function EstimatorSection({ initial, standalone }: { initial: CataloguePayload | null; standalone?: boolean }) {
  const t = useTranslations("site.estimator");
  const te = useTranslations("site.estimate");
  const locale = useLocale() as Locale;
  const uid = useId();
  const quote = useQuote();
  const { catalogue } = useSiteCatalogue(initial);
  const [text, setText] = useState("");
  const N = (n: number) => formatNumber(n, locale);
  const est = useEstimate(quote.items, quote.cart.emp, quote.count > 0);
  const packs = (catalogue?.bundles ?? []).filter((b) => b.active);
  const found = useMemo(() => {
    const words = normalizeText(text).split(/\s+/).filter(Boolean);
    if (!words.length || !catalogue) return [];
    return catalogue.services
      .filter((s) => s.active && words.every((w) => normalizeText(`${s.name.en} ${s.name.ar} ${s.id} ${s.authority.code}`).includes(w)))
      .slice(0, 7);
  }, [text, catalogue]);
  const nameOf = (id: string, pack: boolean) => (pack ? pick(catalogue?.bundles.find((b) => b.id === id)?.name, locale) : pick(catalogue?.services.find((s) => s.id === id)?.name, locale)) || id;
  const rows = [...quote.cart.buns.map((id) => ({ id, pack: true })), ...quote.cart.svcs.map((id) => ({ id, pack: false }))];
  const step = (k: "emp" | "veh", d: number) => quote.setCount(k, quote.cart[k] + d);
  const counter = (k: "emp" | "veh", icon: "users" | "car", label: string, less: string, more: string) => (
    <div className="count">
      <label htmlFor={`${uid}-${k}`}>
        <Icon name={icon} size={18} />
        {label}
      </label>
      <div className="stepper-n">
        <button type="button" className="btn ghost icon sm" onClick={() => step(k, -1)} aria-label={less}>
          -
        </button>
        <input className="input num" id={`${uid}-${k}`} type="number" min={1} max={500} value={quote.cart[k]} onChange={(e) => quote.setCount(k, parseInt(e.target.value, 10) || 1)} />
        <button type="button" className="btn ghost icon sm" onClick={() => step(k, 1)} aria-label={more}>
          +
        </button>
      </div>
    </div>
  );
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      <div className="est-grid rv">
        <div className="card pad est-left">
          <div className="est-step">
            <h3>
              <i>1</i>
              {t("step1")}
            </h3>
            {packs.length ? (
              <div className="pack-chips">
                {packs.map((b) => {
                  const on = quote.hasPack(b.id);
                  return (
                    <button key={b.id} type="button" className="pack-chip" aria-pressed={on} onClick={() => quote.togglePack(b.id)}>
                      <Icon name={on ? "check" : b.icon} size={16} />
                      {pick(b.name, locale)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted small">{t("noPacks")}</p>
            )}
          </div>
          <div className="est-step">
            <h3>
              <i>2</i>
              {t("step2")}
            </h3>
            <div className="search">
              <Icon name="search" size={18} />
              <input className="input" id="estQ" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} aria-controls="estRes" />
            </div>
            <ul className="est-res" id="estRes">
              {text.trim() && found.length === 0 ? <li className="none">{t("noMatch")}</li> : null}
              {found.map((s) => {
                const on = quote.hasService(s.id);
                return (
                  <li key={s.id}>
                    <button type="button" aria-pressed={on} onClick={() => quote.toggleService(s.id)}>
                      <span className="grow">
                        <b>{pick(s.name, locale)}</b>
                        <small>
                          {s.authority.code} · {s.days.max !== null ? t("daysUpTo", { n: N(s.days.max) }) : t("daysTbc")}
                        </small>
                      </span>
                      <span className="num">
                        <OurFeeText service={s} />
                      </span>
                      <Icon name={on ? "check" : "plus"} size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <ul className="est-sel" id="estSel">
              {rows.map((r, i) => {
                const line = est.data?.lines[i];
                const qty = !r.pack ? line?.lines?.[0]?.quantity : undefined;
                const unit = r.pack ? packUnit(r.id) : "one";
                return (
                  <li key={`${r.pack ? "p" : "s"}-${r.id}`}>
                    <span className="grow">
                      <b>{nameOf(r.id, r.pack)}</b>
                      <small>{[r.pack ? t("packLabel") : null, qty && qty > 1 ? `× ${N(qty)}` : unit === "emp" ? `× ${N(quote.cart.emp)} ${t("employees").toLowerCase()}` : unit === "veh" ? `× ${N(quote.cart.veh)} ${t("vehicles").toLowerCase()}` : null].filter(Boolean).join(" · ")}</small>
                    </span>
                    <span className="num">{line ? (line.fee_minor ? formatMoney(line.fee_minor, locale) : te("quote")) : ""}</span>
                    <button type="button" className="mini" onClick={() => (r.pack ? quote.togglePack(r.id) : quote.toggleService(r.id))} aria-label={`${t("remove")}: ${nameOf(r.id, r.pack)}`}>
                      <Icon name="x" size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="est-step">
            <h3>
              <i>3</i>
              {t("step3")}
            </h3>
            <div className="counts">
              {counter("emp", "users", t("employees"), t("fewerEmployees"), t("moreEmployees"))}
              {counter("veh", "car", t("vehicles"), t("fewerVehicles"), t("moreVehicles"))}
            </div>
          </div>
        </div>
        <aside className="card raised est-right" id="estSum" aria-live="polite">
          <div className="est-h">
            <span className="eyebrow">{t("yourEstimate")}</span>
            <span className="chip info plain">{t("indicative")}</span>
          </div>
          {quote.count ? (
            est.data ? (
              <>
                <EstimateSummaryLines est={est.data} />
                <div className="stack">
                  <button className="btn primary lg" type="button" onClick={() => quote.openQuote()}>
                    {t("requestQuote")}
                  </button>
                  <div className="row">
                    <WhatsAppButton className="btn whatsapp grow" size={16}>
                      WhatsApp
                    </WhatsAppButton>
                    <button className="btn ghost" type="button" onClick={quote.clear}>
                      {t("clear")}
                    </button>
                  </div>
                </div>
              </>
            ) : est.isError ? (
              <p className="muted">{t("error")}</p>
            ) : (
              <p className="muted">{t("calculating")}</p>
            )
          ) : (
            <div className="empty">
              <Icon name="receipt" size={30} />
              <b>{t("emptyTitle")}</b>
              <p>{t("emptyText")}</p>
              {packs[0] ? (
                <button className="btn soft" type="button" onClick={() => quote.togglePack(packs[0]!.id)}>
                  {t("tryPack", { name: pick(packs[0].name, locale) })}
                </button>
              ) : null}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
