"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useCatalogue } from "@/hooks/useCatalogue";
import { groupByCategory } from "@/lib/catalogue/filter";
import type { Bundle, Service } from "@/lib/api/types";
import { formatMoney, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { JourneyBlock } from "./Journey";
import { EmptyBlock, ErrorBlock, GovTag, Ico, SkeletonView } from "./ui";

type View = "browse" | "az" | "journey" | "saved";

/** The demo's service browser: search, Browse / A to Z / My journey / Saved, packs, top picks, topics, filters and favourites; all from the real catalogue. */
export function ServiceBrowse({ onPick, onPickPack, initialQuery = "" }: { onPick: (s: Service, forFamily?: number | null) => void; onPickPack: (b: Bundle) => void; initialQuery?: string }) {
  const t = useTranslations("personal");
  const tc = useTranslations("catalogue");
  const locale = useLocale() as Locale;
  const cat = useCatalogue({ audience: "individual", initial: { q: initialQuery } });
  const { catalogue, results, filters, setFilter, reset, favouriteSet, toggleFavourite, recent, byId } = cat;
  const [view, setView] = useState<View>("browse");
  const [showAll, setShowAll] = useState(false);
  const individual = useMemo(() => (catalogue?.services ?? []).filter((s) => s.pe && s.active), [catalogue]);
  const packs = useMemo(() => (catalogue?.bundles ?? []).filter((b) => b.active && b.items.length > 0 && b.items.every((id) => byId.get(id)?.pe)), [catalogue, byId]);
  if (cat.isLoading) return <SkeletonView label={tc("loading")} />;
  if (cat.isError || !catalogue) return <ErrorBlock title={tc("errorTitle")} text={tc("errorText")} onRetry={() => void cat.refetch()} />;
  const iconOf = (s: Service) => catalogue.categories.find((c) => c.id === s.category)?.icon ?? "file";
  const catShort = (name: string) => name.split(" and ")[0]!.split(" و")[0]!;
  const isDefault = !filters.q.trim() && view === "browse" && !filters.category && !filters.popularOnly && filters.maxDays === null && !filters.authority;
  const list = view === "saved" ? results.filter((s) => favouriteSet.has(s.id)) : results;

  const row = (s: Service) => {
    const fav = favouriteSet.has(s.id);
    const d = s.days;
    const our = s.our_fee.quote_required || s.our_fee.amount_minor === null ? t("fee.requestQuote") : t("fee.from", { amount: formatMoney(s.our_fee.amount_minor, locale) });
    return (
      <div className="svcw" key={s.id} data-testid={`service-${s.id}`}>
        <button type="button" className="svc" onClick={() => onPick(s)}>
          <Ico name={iconOf(s)} />
          <div className="grow">
            <div className="t">
              <span className="sr-only">{tc("select")}: </span>
              {pick(s.name, locale)}
            </div>
            <div className="s">
              {s.authority.code} · {d.min !== null && d.max !== null ? t("browse.days", { min: formatNumber(d.min, locale), max: formatNumber(d.max, locale) }) : t("browse.daysTbc")} · {our}
              {" · "}
              {t("browse.govFee")} <GovTag status={s.gov_fee.status} />
            </div>
          </div>
        </button>
        <button type="button" className={cx("fav", fav && "on")} aria-pressed={fav} aria-label={`${fav ? tc("unfavourite") : tc("favourite")}: ${pick(s.name, locale)}`} onClick={() => toggleFavourite(s.id)}>
          <Icon name="star" size={20} />
        </button>
      </div>
    );
  };
  const topics = catalogue.categories.map((c) => ({ c, n: individual.filter((s) => s.category === c.id).length })).filter((x) => x.n);
  const grouped = groupByCategory(catalogue, list).map((g) => (
    <div key={g.category.id}>
      <h3 className="grp">{pick(g.category.name, locale)}</h3>
      <div className="svc-list">{g.services.map(row)}</div>
    </div>
  ));
  const recentServices = recent.map((id) => byId.get(id)).filter((x): x is Service => !!x && x.pe);
  const top = individual.filter((s) => s.popular && !recentServices.includes(s)).slice(0, 4);
  const authorities = catalogue.authorities.filter((a) => individual.some((s) => s.authority.code === a.code));

  let body: React.ReactNode;
  if (view === "journey") body = <div style={{ marginTop: 14 }}><JourneyBlock full onPick={onPick} /></div>;
  else if (isDefault) {
    body = (
      <>
        {packs.length ? (
          <>
            <h3 className="grp">{t("browse.packs")}</h3>
            <div className="packs">
              {packs.map((b) => {
                const e = b.estimate;
                return (
                  <button key={b.id} type="button" className="pack" onClick={() => onPickPack(b)} data-testid={`pack-${b.id}`}>
                    <Ico name={b.icon || "briefcase"} tone="gold" size={22} />
                    <div className="grow">
                      <div className="t">{pick(b.name, locale)}</div>
                      <div className="est">
                        {e && !e.fee_to_confirm ? <b className="num">{formatMoney(e.total_minor, locale)}</b> : <b>{t("fee.requestQuote")}</b>}
                        <span className="muted">{t("browse.packMeta", { n: formatNumber(b.items.length, locale) })}{e?.gov_fee_to_confirm ? ` · ${t("fee.status.to_confirm")}` : e ? ` · ${t("fee.status.indicative")}` : ""}</span>
                      </div>
                    </div>
                    {b.discount_pct > 0 ? <span className="chip gold plain">{t("browse.packDiscount", { n: formatNumber(b.discount_pct, locale) })}</span> : null}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
        <h3 className="grp">{t("browse.topPicks")}</h3>
        <div className="svc-list">{[...recentServices.slice(0, 1), ...top].map(row)}</div>
        <h3 className="grp">{t("browse.topics")}</h3>
        <div className="cgrid">
          {topics.map(({ c, n }) => (
            <button key={c.id} type="button" className="cc" onClick={() => setFilter({ category: c.id })}>
              <Ico name={c.icon} />
              <b>{catShort(pick(c.name, locale))}</b>
              <span>{t("browse.serviceCount", { n })}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn ghost block" style={{ marginTop: 16 }} aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? t("browse.hideAll") : t("browse.showAll", { n: formatNumber(individual.length, locale) })}
        </button>
        {showAll ? grouped : null}
      </>
    );
  } else {
    const sorted = view === "az" ? [...list].sort((a, b) => pick(a.name, locale).localeCompare(pick(b.name, locale), locale)) : list;
    let curLetter = "";
    body = (
      <>
        <div className="tiny muted" role="status" style={{ marginTop: 14 }}>
          {t("browse.count", { n: formatNumber(list.length, locale), total: formatNumber(individual.length, locale) })}
        </div>
        {view === "az" ? (
          <div className="svc-list">
            {sorted.map((s) => {
              const l = (pick(s.name, locale)[0] ?? "").toUpperCase();
              const head = l !== curLetter ? <h3 className="grp az" key={`h-${s.id}`}>{(curLetter = l)}</h3> : null;
              return [head, row(s)];
            })}
          </div>
        ) : (
          <div className="svc-list">{sorted.map(row)}</div>
        )}
        {list.length === 0 ? (
          view === "saved" ? (
            <EmptyBlock icon="star" tone="gold" title={t("browse.noFavTitle")} text={t("browse.noFavText")} action={<button type="button" className="btn soft" onClick={() => setView("browse")}>{t("browse.browse")}</button>} />
          ) : (
            <EmptyBlock icon="search" title={t("browse.noneTitle")} text={t("browse.noneText")} action={<button type="button" className="btn ghost" onClick={reset}>{t("browse.clear")}</button>} />
          )
        ) : null}
      </>
    );
  }
  return (
    <div>
      <div className="page-h" style={{ marginTop: 0 }}>
        <h1>{t("browse.title")}</h1>
        <p>{t("browse.lead", { n: formatNumber(individual.length, locale) })}</p>
      </div>
      <div className="search">
        <span aria-hidden="true"><Icon name="search" size={18} /></span>
        <input className="input" type="search" value={filters.q} onChange={(e) => setFilter({ q: e.target.value })} placeholder={t("browse.searchPlaceholder")} aria-label={tc("search")} autoComplete="off" />
      </div>
      <div className="seg" role="tablist" aria-label={t("browse.view")} style={{ marginTop: 12 }}>
        {([["browse", t("browse.viewBrowse")], ["az", t("browse.viewAz")], ["journey", t("browse.viewJourney")], ["saved", `${t("browse.viewSaved")} (${formatNumber(favouriteSet.size, locale)})`]] as [View, string][]).map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => setView(k)}>
            {l}
          </button>
        ))}
      </div>
      {view !== "journey" && !isDefault ? (
        <>
          <div className="cats" role="group" aria-label={tc("categories")}>
            <button type="button" className="cat" aria-pressed={filters.category === null} onClick={() => setFilter({ category: null })}>
              {tc("allCategories")} <i>{formatNumber(individual.length, locale)}</i>
            </button>
            {topics.map(({ c, n }) => (
              <button key={c.id} type="button" className="cat" aria-pressed={filters.category === c.id} onClick={() => setFilter({ category: filters.category === c.id ? null : c.id })}>
                <Icon name={c.icon} size={16} /> {catShort(pick(c.name, locale))} <i>{formatNumber(n, locale)}</i>
              </button>
            ))}
          </div>
          <div className="filters">
            <button type="button" className="cat" aria-pressed={filters.popularOnly} onClick={() => setFilter({ popularOnly: !filters.popularOnly })}>{tc("popular")}</button>
            <button type="button" className="cat" aria-pressed={filters.maxDays === 3} onClick={() => setFilter({ maxDays: filters.maxDays === 3 ? null : 3 })}>{t("browse.fast")}</button>
            <select className="input sel" aria-label={tc("authority")} value={filters.authority ?? ""} onChange={(e) => setFilter({ authority: e.target.value || null })}>
              <option value="">{tc("allAuthorities")}</option>
              {authorities.map((a) => (
                <option key={a.code} value={a.code}>{a.code}</option>
              ))}
            </select>
          </div>
        </>
      ) : null}
      <div id="svc-results">{body}</div>
      <p className="tiny muted" style={{ marginTop: 16 }}>{t("browse.note")}</p>
    </div>
  );
}
