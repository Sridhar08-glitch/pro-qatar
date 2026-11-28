"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { Input, Select } from "@/components/ui/forms/Input";
import { PriceTag } from "@/components/ui/PriceTag";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useCatalogue } from "@/hooks/useCatalogue";
import type { Service } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { groupByCategory } from "@/lib/catalogue/filter";
import { pick, type Locale } from "@/lib/i18n/config";
import s from "./ServicePicker.module.css";

export interface ServicePickerProps {
  audience: "company" | "individual";
  onPick: (service: Service) => void;
  initialQuery?: string;
}

/** Catalogue browsing for the apply flow: instant search, category rail, authority/popular/duration filters, favourites, recently used, A to Z. */
export function ServicePicker({ audience, onPick, initialQuery = "" }: ServicePickerProps) {
  const t = useTranslations("catalogue");
  const locale = useLocale() as Locale;
  const cat = useCatalogue({ audience, initial: { q: initialQuery } });
  const [az, setAz] = useState(false);
  const { catalogue, results, filters, setFilter, reset, favouriteSet, toggleFavourite, recent, byId } = cat;

  const groups = useMemo(() => (catalogue && az ? groupByCategory(catalogue, results) : []), [catalogue, results, az]);
  const recentServices = recent.map((id) => byId.get(id)).filter((x): x is Service => !!x && (audience === "individual" ? x.pe : x.co));

  if (cat.isLoading) return <SkeletonList rows={5} label={t("loading")} />;
  if (cat.isError || !catalogue) {
    return <EmptyState icon="alert" title={t("errorTitle")} text={t("errorText")} action={<Button variant="soft" onClick={() => void cat.refetch()}>{t("retry")}</Button>} />;
  }
  const catName = (id: string) => pick(catalogue.categories.find((c) => c.id === id)?.name, locale);

  const card = (svc: Service) => {
    const fav = favouriteSet.has(svc.id);
    const status = svc.gov_fee.status;
    const d = svc.days;
    return (
      <li key={svc.id} className={s.card} data-testid={`service-${svc.id}`}>
        <div className={s.head}>
          <div className={s.name}>{pick(svc.name, locale)}</div>
          <button type="button" className={`${s.favBtn} ${fav ? s.favOn : ""}`} aria-pressed={fav} aria-label={fav ? t("unfavourite") : t("favourite")} onClick={() => toggleFavourite(svc.id)}>
            <Icon name="star" size={20} style={{ fill: fav ? "currentColor" : "none" }} />
          </button>
        </div>
        <div className={s.meta}>
          <Badge tone="neutral" dot={false} outline>
            {svc.authority.code}
          </Badge>
          <span title={locale === "ar" ? svc.authority.ar : svc.authority.en}>{catName(svc.category)}</span>
          <span>{d.min !== null && d.max !== null ? t("days", { min: formatNumber(d.min, locale), max: formatNumber(d.max, locale) }) : t("daysTbc")}</span>
        </div>
        <div className={s.fee}>
          <div className={s.feeRow}>
            <span>{t("ourFee")}</span>
            {svc.our_fee.quote_required || svc.our_fee.amount_minor === null ? <b>{t("requestQuote")}</b> : <PriceTag amountMinor={svc.our_fee.amount_minor} status="verified" compact from />}
          </div>
          <div className={s.feeRow}>
            <span>{t("govFee")}</span>
            <PriceTag amountMinor={svc.gov_fee.estimate_minor} status={status} />
          </div>
        </div>
        <Button variant="soft" size="sm" iconEnd="arrow" onClick={() => onPick(svc)}>
          {t("select")}
        </Button>
      </li>
    );
  };

  return (
    <div className={s.wrap}>
      <div className={s.controls}>
        <Input label={t("search")} type="search" icon="search" value={filters.q} onChange={(e) => setFilter({ q: e.target.value })} placeholder={t("searchPlaceholder")} />
        <div className={s.rail} role="group" aria-label={t("categories")}>
          <button type="button" className={s.chipBtn} aria-pressed={filters.category === null} onClick={() => setFilter({ category: null })}>
            {t("allCategories")}
          </button>
          {catalogue.categories.map((c) => (
            <button key={c.id} type="button" className={s.chipBtn} aria-pressed={filters.category === c.id} onClick={() => setFilter({ category: filters.category === c.id ? null : c.id })}>
              <Icon name={c.icon} size={16} />
              {pick(c.name, locale)}
            </button>
          ))}
        </div>
        <div className={s.filters}>
          <Select
            label={t("authority")}
            value={filters.authority ?? ""}
            onChange={(e) => setFilter({ authority: e.target.value || null })}
            options={[{ value: "", label: t("allAuthorities") }, ...catalogue.authorities.filter((a) => catalogue.services.some((x) => x.authority.code === a.code)).map((a) => ({ value: a.code, label: `${a.code} · ${locale === "ar" ? a.ar : a.en}` }))]}
          />
          <Select
            label={t("duration")}
            value={filters.maxDays === null ? "" : String(filters.maxDays)}
            onChange={(e) => setFilter({ maxDays: e.target.value ? Number(e.target.value) : null })}
            options={[
              { value: "", label: t("anyDuration") },
              { value: "3", label: t("upToDays", { n: formatNumber(3, locale) }) },
              { value: "7", label: t("upToDays", { n: formatNumber(7, locale) }) },
              { value: "14", label: t("upToDays", { n: formatNumber(14, locale) }) },
            ]}
          />
          <Button variant="ghost" size="sm" aria-pressed={filters.popularOnly} onClick={() => setFilter({ popularOnly: !filters.popularOnly })} icon="sparkle">
            {t("popular")}
          </Button>
          <Button variant="ghost" size="sm" aria-pressed={filters.favouritesOnly} onClick={() => setFilter({ favouritesOnly: !filters.favouritesOnly })} icon="star">
            {t("favourites")}
          </Button>
          <Button variant="ghost" size="sm" aria-pressed={az} onClick={() => setAz((v) => !v)} icon="filter">
            {t("byCategory")}
          </Button>
          <Select label={t("sort")} value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value as typeof filters.sort })} options={[{ value: "popular", label: t("sortPopular") }, { value: "az", label: t("sortAz") }, { value: "fastest", label: t("sortFastest") }]} />
        </div>
      </div>
      {recentServices.length > 0 && !filters.q ? (
        <div className={s.recent} aria-label={t("recent")}>
          <span className="small muted">{t("recent")}</span>
          {recentServices.map((svc) => (
            <button key={svc.id} type="button" className={s.chipBtn} onClick={() => onPick(svc)}>
              {pick(svc.name, locale)}
            </button>
          ))}
        </div>
      ) : null}
      <div className={s.count} role="status" aria-live="polite">
        {t("results", { count: results.length })}
      </div>
      {results.length === 0 ? (
        <EmptyState
          icon="search"
          title={t("emptyTitle")}
          text={t("emptyText")}
          action={
            <Button variant="soft" onClick={reset}>
              {t("clearFilters")}
            </Button>
          }
        />
      ) : az ? (
        <div className="stack" style={{ gap: 24 }}>
          {groups.map((g) => (
            <section key={g.category.id} aria-labelledby={`cat-${g.category.id}`}>
              <h3 id={`cat-${g.category.id}`} style={{ fontSize: 16, marginBottom: 12 }}>
                {pick(g.category.name, locale)}
              </h3>
              <ul className={s.list}>{g.services.map(card)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className={s.list}>{results.map(card)}</ul>
      )}
    </div>
  );
}
