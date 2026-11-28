"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useServiceMemory } from "@/hooks/useCatalogue";
import type { CataloguePayload, Service } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useServiceDetail, useSiteCatalogue } from "./hooks";
import { DEFAULT_SITE_FILTERS, authorityCounts, azLetter, filterSiteServices, matchesSite, type AudienceFilter, type DurationFilter, type SiteFilters } from "./lib";
import { AuthChip, Chevron, GovFeeText, OurFeeText, FeeStatusChip, SecHead, WhatsAppButton } from "./parts";
import { useQuote } from "./quote";
import { chipOf } from "./lib";

const PAGE_DESKTOP = 24;
const PAGE_MOBILE = 9;

function useDurationText() {
  const t = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const N = (n: number) => formatNumber(n, locale);
  return {
    long: (s: Pick<Service, "days">) => {
      const { min, max } = s.days;
      if (max === null || min === null) return t("daysTbc");
      return min === max ? t("daysOne", { n: max }) : t("daysRange", { min: N(min), max: N(max) });
    },
    short: (s: Pick<Service, "days">) => {
      const { min, max } = s.days;
      if (max === null || min === null) return t("daysTbcShort");
      return min === max ? t("daysShortOne", { n: N(max) }) : t("daysShortRange", { min: N(min), max: N(max) });
    },
  };
}

/** Expanded details of a service card: documents, stages and the fee lines, read from GET /catalogue/services/{id}/. */
function ServiceInlineDetail({ id, service }: { id: string; service: Service }) {
  const t = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const dur = useDurationText();
  const { data, isPending, isError } = useServiceDetail(id);
  const gov = data?.government_fees.find((f) => f.source?.url)?.source?.url ?? null;
  return (
    <div className="svc-det" id={`det-${id}`}>
      {isPending ? <p className="muted small">{t("loading")}</p> : null}
      {isError ? <p className="muted small">{t("detailError")}</p> : null}
      {data ? (
        <div className="det-cols">
          <div>
            <h4>{t("documents")}</h4>
            {data.documents.length ? (
              <ul className="docs">
                {data.documents.map((d) => (
                  <li key={d.id}>
                    <Icon name="file" size={14} />
                    <span>
                      {pick(d.name, locale)} {d.required ? null : <em className="muted">({t("optional")})</em>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{t("documentsTbc")}</p>
            )}
          </div>
          <div>
            <h4>{t("howWeTrack")}</h4>
            <ol className="flow">
              {data.stages.map((s) => (
                <li key={s.n}>{pick(s.label, locale)}</li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
      <dl className="det-fees">
        <div>
          <dt>{t("ourFee")}</dt>
          <dd>
            <OurFeeText service={service} />
          </dd>
        </div>
        <div>
          <dt>{t("govFee")}</dt>
          <dd>
            <GovFeeText service={service} />
            {gov ? (
              <>
                {" "}
                <a href={gov} target="_blank" rel="noopener noreferrer">
                  {t("source")}
                </a>
              </>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>{t("time")}</dt>
          <dd>{dur.long(service)}</dd>
        </div>
        <div>
          <dt>{t("authority")}</dt>
          <dd>{pick({ en: service.authority.en, ar: service.authority.ar }, locale)}</dd>
        </div>
      </dl>
      <p>
        <Link href={`/services/${encodeURIComponent(id)}`}>{t("fullDetails")}</Link>
      </p>
    </div>
  );
}

interface Common {
  open: boolean;
  fav: boolean;
  inQuote: boolean;
  onToggleOpen: () => void;
  onFav: () => void;
  onQuote: () => void;
  onToggleQuote: () => void;
  catLabel: string;
  icon: string;
}

function ServiceCard({ s, c }: { s: Service; c: Common }) {
  const t = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const dur = useDurationText();
  const name = pick(s.name, locale);
  return (
    <article className={`svc-card${c.open ? " open" : ""}`} id={`svc-${s.id}`}>
      <div className="svc-top">
        <span className="svc-ic">
          <Icon name={c.icon} size={20} />
        </span>
        <AuthChip code={s.authority.code} name={pick({ en: s.authority.en, ar: s.authority.ar }, locale)} />
        {s.popular ? (
          <span className="chip gold plain">
            <Icon name="star" size={12} />
            {t("popular")}
          </span>
        ) : null}
        <button className="fav" type="button" onClick={c.onFav} aria-pressed={c.fav} aria-label={t("save", { name })}>
          <Icon name="heart" size={18} />
        </button>
      </div>
      <h3 className="svc-name">
        <Link href={`/services/${encodeURIComponent(s.id)}`}>{name}</Link>
      </h3>
      <p className="svc-who">
        {s.co ? <span>{t("companies")}</span> : null}
        {s.pe ? <span>{t("individuals")}</span> : null}
      </p>
      <div className="svc-price">
        <div>
          <small>{t("ourFeeFrom")}</small>
          <OurFeeText service={s} />
        </div>
        <div className="svc-gov">
          <small>+ {t("govAtCost")}</small>
          <FeeStatusChip kind={chipOf(s.gov_fee.status)} />
          <span className="svc-dur">
            <Icon name="clock" size={14} />
            {dur.short(s)}
          </span>
        </div>
      </div>
      <div className="svc-act">
        <button className="btn primary sm" type="button" onClick={c.onQuote}>
          {t("request")}
        </button>
        <button className={`btn ghost sm${c.inQuote ? " on" : ""}`} type="button" onClick={c.onToggleQuote} aria-pressed={c.inQuote}>
          <Icon name={c.inQuote ? "check" : "plus"} size={14} />
          {c.inQuote ? t("added") : t("addToQuote")}
        </button>
        <button className="more" type="button" onClick={c.onToggleOpen} aria-expanded={c.open} aria-controls={`det-${s.id}`} data-detail={s.id}>
          {t("details")}
          <Icon name="chevron-down" size={16} />
        </button>
      </div>
      {c.open ? <ServiceInlineDetail id={s.id} service={s} /> : null}
    </article>
  );
}

function ServiceRow({ s, c }: { s: Service; c: Common }) {
  const t = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const dur = useDurationText();
  return (
    <div className={`svc-row${c.open ? " open" : ""}`} id={`svc-${s.id}`}>
      <button className="row-main" type="button" onClick={c.onToggleOpen} aria-expanded={c.open} data-detail={s.id}>
        <span className="svc-ic sm">
          <Icon name={c.icon} size={16} />
        </span>
        <span className="grow">
          <b>{pick(s.name, locale)}</b>
          <small>{c.catLabel}</small>
        </span>
        <AuthChip code={s.authority.code} />
        <span className="r-dur">{dur.short(s)}</span>
        <span className="r-fee num">
          <OurFeeText service={s} />
        </span>
      </button>
      <div className="r-act">
        <button className={`btn ghost sm${c.inQuote ? " on" : ""}`} type="button" onClick={c.onToggleQuote} aria-pressed={c.inQuote} aria-label={t("addToQuote")}>
          <Icon name={c.inQuote ? "check" : "plus"} size={14} />
        </button>
        <button className="btn primary sm" type="button" onClick={c.onQuote}>
          {t("requestShort")}
        </button>
      </div>
      {c.open ? <ServiceInlineDetail id={s.id} service={s} /> : null}
    </div>
  );
}

/** Section 4: the service showcase. Search, category rail, audience, authority, duration, sort, popular, saved, cards or A to Z, details, add to quote. */
export function ServicesExplorer({ initial, initialFilters, standalone }: { initial: CataloguePayload | null; initialFilters?: Partial<SiteFilters>; standalone?: boolean }) {
  const t = useTranslations("site.svc");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const quote = useQuote();
  const { catalogue, isPending, isError, refetch } = useSiteCatalogue(initial);
  const memory = useServiceMemory();
  const [f, setF] = useState<SiteFilters>({ ...DEFAULT_SITE_FILTERS, ...initialFilters });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [pageSize, setPageSize] = useState(PAGE_DESKTOP);
  const [limit, setLimit] = useState(PAGE_DESKTOP);
  const searchRef = useRef<HTMLInputElement>(null);
  const N = (n: number) => formatNumber(n, locale);

  useEffect(() => {
    if (window.innerWidth < 700) {
      setPageSize(PAGE_MOBILE);
      setLimit(PAGE_MOBILE);
    }
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName ?? "";
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(tag) && searchRef.current) {
        e.preventDefault();
        searchRef.current.focus();
        searchRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const patch = useCallback((p: Partial<SiteFilters>) => {
    setF((x) => ({ ...x, ...p }));
    setLimit(pageSize);
  }, [pageSize]);

  const list = useMemo(() => (catalogue ? filterSiteServices(catalogue, f, locale, memory.favouriteSet) : []), [catalogue, f, locale, memory.favouriteSet]);
  const total = useMemo(() => (catalogue ? catalogue.services.filter((s) => s.active).length : 0), [catalogue]);
  const auths = useMemo(() => (catalogue ? authorityCounts(catalogue) : []), [catalogue]);
  const countFor = (cid: string) => (catalogue ? catalogue.services.filter((s) => matchesSite(s, f, catalogue, memory.favouriteSet, true) && (cid === "all" || (cid === "popular" ? s.popular : s.category === cid))).length : 0);
  const catById = useMemo(() => new Map((catalogue?.categories ?? []).map((c) => [c.id, c])), [catalogue]);
  const byId = useMemo(() => new Map((catalogue?.services ?? []).map((s) => [s.id, s])), [catalogue]);

  const toggleOpen = (id: string) => {
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else {
        n.add(id);
        memory.markUsed(id);
      }
      return n;
    });
  };
  const focusService = (id: string) => {
    const s = byId.get(id);
    if (!s) return;
    setF({ ...DEFAULT_SITE_FILTERS, q: pick(s.name, locale) });
    setOpen((o) => new Set(o).add(id));
    memory.markUsed(id);
    setTimeout(() => document.getElementById(`svc-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const common = (s: Service): Common => ({
    open: open.has(s.id),
    fav: memory.favouriteSet.has(s.id),
    inQuote: quote.hasService(s.id),
    onToggleOpen: () => toggleOpen(s.id),
    onFav: () => {
      if (!memory.favouriteSet.has(s.id)) toast.success(t("savedToast"));
      memory.toggleFavourite(s.id);
    },
    onQuote: () => quote.openQuote({ svc: s.id }),
    onToggleQuote: () => quote.toggleService(s.id),
    catLabel: pick(catById.get(s.category)?.name, locale),
    icon: catById.get(s.category)?.icon ?? "file",
  });

  const shown = f.view === "az" ? list : list.slice(0, limit);
  const groups = useMemo(() => {
    const g = new Map<string, Service[]>();
    for (const s of list) {
      const k = azLetter(pick(s.name, locale));
      g.set(k, [...(g.get(k) ?? []), s]);
    }
    return g;
  }, [list, locale]);

  const railItem = (id: string, icon: string, label: string) => (
    <button key={id} type="button" className="rail-i" aria-pressed={f.cat === id} onClick={() => patch({ cat: id })}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
      <b className="num">{N(countFor(id))}</b>
    </button>
  );

  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={catalogue ? t("lead", { n: N(total), c: N(catalogue.categories.length) }) : t("leadPlain")} />
      {isError && !catalogue ? (
        <div className="empty big">
          <Icon name="alert" size={34} />
          <b>{t("errorTitle")}</b>
          <p>{t("errorText")}</p>
          <button className="btn primary" type="button" onClick={() => void refetch()}>
            {t("retry")}
          </button>
        </div>
      ) : (
        <div className="svc-layout">
          <aside className="svc-rail" id="svcRail" aria-label={t("categories")}>
            {railItem("all", "sparkle", t("allServices"))}
            {railItem("popular", "star", t("mostRequested"))}
            <hr />
            {(catalogue?.categories ?? []).map((c) => railItem(c.id, c.icon, pick(c.name, locale)))}
          </aside>
          <div className="svc-main">
            <div className="svc-bar">
              <div className="search">
                <Icon name="search" size={18} />
                <input ref={searchRef} className="input" id="svcQ" type="search" autoComplete="off" value={f.q} onChange={(e) => patch({ q: e.target.value })} placeholder={t("searchPlaceholder", { n: N(total) })} aria-label={t("searchLabel")} />
              </div>
              <div className="seg" role="group" aria-label={t("whoFor")}>
                {(["all", "company", "individual"] as AudienceFilter[]).map((a) => (
                  <button key={a} type="button" aria-pressed={f.aud === a} onClick={() => patch({ aud: a })}>
                    {t(`aud.${a}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="svc-filters">
              <label className="sel">
                <span>{t("authority")}</span>
                <select className="input" value={f.auth} onChange={(e) => patch({ auth: e.target.value })}>
                  <option value="all">{t("allAuthorities")}</option>
                  {auths.map(([code, n]) => (
                    <option key={code} value={code}>
                      {code} ({N(n)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="sel">
                <span>{t("duration")}</span>
                <select className="input" value={f.dur} onChange={(e) => patch({ dur: e.target.value as DurationFilter })}>
                  {(["all", "3", "7", "14", "long", "tbc"] as DurationFilter[]).map((d) => (
                    <option key={d} value={d}>
                      {t(`dur.${d}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sel">
                <span>{t("sort")}</span>
                <select
                  className="input"
                  value={f.view === "az" ? "az" : f.sort}
                  onChange={(e) => (e.target.value === "az" ? patch({ view: "az", sort: "az" }) : patch({ view: "cards", sort: e.target.value as SiteFilters["sort"] }))}
                >
                  {(["popular", "az", "fast", "fee"] as const).map((o) => (
                    <option key={o} value={o}>
                      {t(`sortBy.${o}`)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="tgl" type="button" aria-pressed={f.pop} onClick={() => patch({ pop: !f.pop })}>
                <Icon name="star" size={16} />
                {t("popularToggle")}
              </button>
              <button className="tgl" type="button" aria-pressed={f.fav} onClick={() => patch({ fav: !f.fav })}>
                <Icon name="heart" size={16} />
                {t("savedToggle")} <b className="num" id="favN">{N(memory.favourites.length)}</b>
              </button>
              <div className="seg view" role="group" aria-label={t("view")}>
                <button type="button" aria-pressed={f.view === "cards"} aria-label={t("viewCards")} onClick={() => patch({ view: "cards", sort: f.sort === "az" ? "popular" : f.sort })}>
                  <Icon name="home" size={16} />
                </button>
                <button type="button" aria-pressed={f.view === "az"} aria-label={t("viewAz")} onClick={() => patch({ view: "az" })}>
                  <Icon name="menu" size={16} />
                </button>
              </div>
            </div>
            <div className="svc-meta">
              <p className="muted small" id="svcCount" aria-live="polite">
                {catalogue ? t("count", { shown: N(Math.min(list.length, f.view === "az" ? list.length : limit)), n: N(list.length), total: N(total) }) : t("loading")}
              </p>
              {memory.recent.length ? (
                <div className="recent">
                  <span>{t("recent")}</span>
                  {memory.recent
                    .filter((id) => byId.has(id))
                    .slice(0, 4)
                    .map((id) => (
                      <button key={id} type="button" className="chip-btn" onClick={() => focusService(id)}>
                        {pick(byId.get(id)?.name, locale)}
                      </button>
                    ))}
                </div>
              ) : null}
            </div>
            <div id="svcOut">
              {isPending && !isError && !catalogue ? <p className="muted">{t("loading")}</p> : null}
              {catalogue && list.length === 0 ? (
                <div className="empty big">
                  <Icon name="search" size={34} />
                  <b>{t("noMatchTitle")}</b>
                  <p>{t("noMatchText")}</p>
                  <div className="row wrap center">
                    <button className="btn primary" type="button" onClick={() => { setF(DEFAULT_SITE_FILTERS); setLimit(pageSize); }}>
                      {t("clearFilters")}
                    </button>
                    <WhatsAppButton size={16}>{t("askWhatsApp")}</WhatsAppButton>
                    <button className="btn ghost" type="button" onClick={() => quote.openQuote({ note: f.q })}>
                      {t("tellUs")}
                    </button>
                  </div>
                </div>
              ) : f.view === "az" ? (
                <>
                  <nav className="alpha" aria-label={t("jumpToLetter")}>
                    {[...groups.keys()].map((k) => (
                      <a key={k} href={`#az-${k}`} onClick={(e) => { e.preventDefault(); document.getElementById(`az-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                        {k}
                      </a>
                    ))}
                  </nav>
                  <div className="svc-list">
                    {[...groups.entries()].map(([k, items]) => (
                      <div key={k}>
                        <h3 className="az-h" id={`az-${k}`}>
                          {k}
                        </h3>
                        {items.map((s) => (
                          <ServiceRow key={s.id} s={s} c={common(s)} />
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="svc-grid">
                    {shown.map((s) => (
                      <ServiceCard key={s.id} s={s} c={common(s)} />
                    ))}
                  </div>
                  {list.length > limit ? (
                    <div className="center-row">
                      <button className="btn ghost" type="button" onClick={() => setLimit((l) => l + pageSize)}>
                        {t("showMore", { n: N(Math.min(pageSize, list.length - limit)) })} ({N(list.length - limit)} {t("left")})
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
            <p className="note">
              <Icon name="alert" size={14} /> {t("note")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export { Chevron };
