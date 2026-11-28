"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { FeeBreakdown } from "@/components/domain/FeeBreakdown";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload, InvoiceLine, Service } from "@/lib/api/types";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import type { FeeComponent, ServiceDetailExtra, SourceRef } from "./api";
import { useServiceDetail, useSiteCatalogue } from "./hooks";
import { AuthChip, FeeStatusChip, OurFeeText, Steps } from "./parts";
import { chipOf } from "./lib";
import { useQuote } from "./quote";

function Source({ s }: { s: SourceRef | null }) {
  const t = useTranslations("site.detail");
  if (!s?.url) return null;
  return (
    <a className="sd-src" href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>
      {s.type === "official" ? t("officialSource") : t("secondarySource")}
    </a>
  );
}

function FeeTable({ rows, empty }: { rows: FeeComponent[]; empty: string }) {
  const t = useTranslations("site.detail");
  const locale = useLocale() as Locale;
  if (!rows.length) return <p className="muted small">{empty}</p>;
  return (
    <div className="table-wrap">
      <table className="table sd-table">
        <thead>
          <tr>
            <th>{t("component")}</th>
            <th>{t("amount")}</th>
            <th>{t("basis")}</th>
            <th>{t("source")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <b>{pick(r.label, locale)}</b>
                {r.conditions ? <small className="muted sd-cond">{r.conditions}</small> : null}
              </td>
              <td className="num">{r.to_be_confirmed || r.amount_minor === null ? <span className="fs fs-tbc">{t("toConfirm")}</span> : formatMoney(r.amount_minor, locale)}</td>
              <td>{r.unit}</td>
              <td>
                <Source s={r.source} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ServiceDetailView({ id, initial, catalogue: initialCatalogue }: { id: string; initial: (Service & ServiceDetailExtra) | null; catalogue: CataloguePayload | null }) {
  const t = useTranslations("site.detail");
  const ts = useTranslations("site.svc");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const quote = useQuote();
  const { catalogue } = useSiteCatalogue(initialCatalogue);
  const { data: s, isPending, isError } = useServiceDetail(id, initial);
  const N = (n: number) => formatNumber(n, locale);
  if (!s) {
    return (
      <div className="wrap sd-wrap">
        <div className="empty big">
          <Icon name={isPending ? "clock" : "search"} size={34} />
          <b>{isPending ? ts("loading") : isError ? t("notFoundTitle") : t("notFoundTitle")}</b>
          {!isPending ? <p>{t("notFoundText")}</p> : null}
          {!isPending ? (
            <Link className="btn primary" href="/services">
              {t("backToServices")}
            </Link>
          ) : null}
        </div>
      </div>
    );
  }
  const name = pick(s.name, locale);
  const cat = catalogue?.categories.find((c) => c.id === s.category);
  const related = (catalogue?.services ?? []).filter((x) => x.active && x.category === s.category && x.id !== s.id).slice(0, 6);
  const govOfficial = s.government_fees.find((f) => f.source?.type === "official" && f.source.url)?.source?.url ?? s.government_fees.find((f) => f.source?.url)?.source?.url ?? null;
  const lines: InvoiceLine[] = [];
  if (s.our_fee.amount_minor !== null && s.our_fee.status !== "unset") lines.push({ id: 1, kind: "service_fee", description: { en: "Our fee", ar: "رسومنا" }, quantity: 1, unit_minor: s.our_fee.amount_minor, amount_minor: s.our_fee.amount_minor, authority: null, gov_paid_minor: null, receipt_url: null, at_cost: false });
  if (s.gov_fee.status !== "to_confirm" && s.gov_fee.estimate_minor !== null) lines.push({ id: 2, kind: "gov_fee", description: { en: "Government fee", ar: "الرسوم الحكومية" }, quantity: 1, unit_minor: s.gov_fee.estimate_minor, amount_minor: s.gov_fee.estimate_minor, authority: s.authority.code, gov_paid_minor: null, receipt_url: null, at_cost: true });
  const applyHref = s.pe ? `/me/apply?service=${encodeURIComponent(s.id)}` : `/company/requests/new?service=${encodeURIComponent(s.id)}`;
  const days = s.days.min !== null && s.days.max !== null ? (s.days.min === s.days.max ? ts("daysOne", { n: s.days.max }) : ts("daysRange", { min: N(s.days.min), max: N(s.days.max) })) : ts("daysTbc");
  const required = s.documents.filter((d) => d.required);
  const optional = s.documents.filter((d) => !d.required);
  return (
    <div className="wrap sd-wrap">
      <Breadcrumbs label={tc("breadcrumbs")} items={[{ label: tc("home"), href: "/" }, { label: t("services"), href: "/services" }, { label: name }]} />
      <header className="sd-head">
        <div className="row wrap">
          <AuthChip code={s.authority.code} name={pick({ en: s.authority.en, ar: s.authority.ar }, locale)} />
          {s.popular ? (
            <span className="chip gold plain">
              <Icon name="star" size={12} />
              {ts("popular")}
            </span>
          ) : null}
          {cat ? <span className="chip plain">{pick(cat.name, locale)}</span> : null}
        </div>
        <h1 className="display sd-title">{name}</h1>
        {s.official_name && pick(s.official_name, locale) !== name ? <p className="muted">{pick(s.official_name, locale)}</p> : null}
        {s.description && pick(s.description, locale) ? <p className="lead">{pick(s.description, locale)}</p> : null}
        <p className="svc-who">
          {s.co ? <span>{ts("companies")}</span> : null}
          {s.pe ? <span>{ts("individuals")}</span> : null}
        </p>
        <div className="row wrap">
          <button className="btn primary lg" type="button" onClick={() => quote.openQuote({ svc: s.id })}>
            {t("request")}
          </button>
          <button className={`btn ghost lg${quote.hasService(s.id) ? " on" : ""}`} type="button" onClick={() => quote.toggleService(s.id)} aria-pressed={quote.hasService(s.id)}>
            <Icon name={quote.hasService(s.id) ? "check" : "plus"} size={16} />
            {quote.hasService(s.id) ? ts("added") : ts("addToQuote")}
          </button>
          <Link className="btn soft lg" href={applyHref}>
            {t("applyOnline")}
          </Link>
        </div>
      </header>

      <div className="sd-grid">
        <div className="sd-main">
          <section className="card pad" aria-labelledby="sd-fees">
            <h2 id="sd-fees">{t("fees")}</h2>
            <p className="muted small">{t("feesLead")}</p>
            <div className="sd-fee-row">
              <div>
                <small>{ts("ourFee")}</small>
                <div>
                  <OurFeeText service={s} />
                </div>
              </div>
              <div>
                <small>{ts("govFee")}</small>
                <div>
                  {s.gov_fee.status !== "to_confirm" && s.gov_fee.estimate_minor !== null ? <b className="num">{formatMoney(s.gov_fee.estimate_minor, locale)}</b> : <b>{t("toConfirm")}</b>} <FeeStatusChip kind={chipOf(s.gov_fee.status)} />
                  {govOfficial ? (
                    <>
                      {" "}
                      <a href={govOfficial} target="_blank" rel="noopener noreferrer">
                        {t("officialSource")}
                      </a>
                    </>
                  ) : null}
                </div>
              </div>
              <div>
                <small>{ts("time")}</small>
                <div>
                  <b>{days}</b>
                </div>
              </div>
            </div>
            {lines.length ? <FeeBreakdown lines={lines} govStatus={s.gov_fee.status} govSourceUrl={govOfficial} /> : null}
            {s.price_note && pick(s.price_note, locale) ? <p className="note">{pick(s.price_note, locale)}</p> : null}
            <h3>{t("govFeeComponents")}</h3>
            <FeeTable rows={s.government_fees} empty={t("noGovFees")} />
            {s.third_party_fees.length ? (
              <>
                <h3>{t("thirdPartyFees")}</h3>
                <FeeTable rows={s.third_party_fees} empty="" />
              </>
            ) : null}
          </section>

          <section className="card pad" aria-labelledby="sd-docs">
            <h2 id="sd-docs">{t("documents")}</h2>
            {s.documents.length === 0 ? (
              <p className="muted">{ts("documentsTbc")}</p>
            ) : (
              <>
                {required.length ? <h3>{t("requiredDocs")}</h3> : null}
                <ul className="sd-docs">
                  {required.map((d) => (
                    <li key={d.id}>
                      <Icon name="file" size={16} />
                      <div>
                        <b>{pick(d.name, locale)}</b>
                        {pick(d.instructions, locale) ? <small className="muted">{pick(d.instructions, locale)}</small> : null}
                        <small className="muted">{t("fileRules", { types: d.accepted_types.join(", ").toUpperCase(), size: N(d.max_size_mb) })}</small>
                      </div>
                      <Source s={d.source} />
                    </li>
                  ))}
                </ul>
                {optional.length ? <h3>{t("optionalDocs")}</h3> : null}
                <ul className="sd-docs">
                  {optional.map((d) => (
                    <li key={d.id}>
                      <Icon name="file" size={16} />
                      <div>
                        <b>{pick(d.name, locale)}</b>
                        {pick(d.instructions, locale) ? <small className="muted">{pick(d.instructions, locale)}</small> : null}
                      </div>
                      <Source s={d.source} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="card pad" aria-labelledby="sd-flow">
            <h2 id="sd-flow">{t("howWeTrack")}</h2>
            <p className="muted small">{t("howWeTrackLead")}</p>
            <Steps labels={s.stages.map((x) => pick(x.label, locale))} now={0} />
          </section>

          {(s.steps?.length || s.conditions?.length) ? (
            <section className="card pad" aria-labelledby="sd-proc">
              <h2 id="sd-proc">{t("process")}</h2>
              {s.steps?.length ? (
                <ol className="flow">
                  {s.steps.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ol>
              ) : null}
              {s.conditions?.length ? (
                <>
                  <h3>{t("conditions")}</h3>
                  <ul className="ticks">
                    {s.conditions.map((x, i) => (
                      <li key={i}>
                        <Icon name="check-circle" size={18} />
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
          ) : null}
        </div>

        <aside className="sd-side">
          <section className="card pad">
            <h2>{t("facts")}</h2>
            <dl className="det-fees sd-facts">
              <div>
                <dt>{ts("authority")}</dt>
                <dd>{s.authority_current_name || pick({ en: s.authority.en, ar: s.authority.ar }, locale)}</dd>
              </div>
              {s.channel ? (
                <div>
                  <dt>{t("channel")}</dt>
                  <dd>{s.channel}</dd>
                </div>
              ) : null}
              {s.applicant ? (
                <div>
                  <dt>{t("applicant")}</dt>
                  <dd>{s.applicant}</dd>
                </div>
              ) : null}
              {s.validity ? (
                <div>
                  <dt>{t("validity")}</dt>
                  <dd>{s.validity}</dd>
                </div>
              ) : null}
              {s.processing?.official ? (
                <div>
                  <dt>{t("officialTime")}</dt>
                  <dd>{s.processing.official}</dd>
                </div>
              ) : null}
              {s.late_renewal_penalty ? (
                <div>
                  <dt>{t("latePenalty")}</dt>
                  <dd>{s.late_renewal_penalty}</dd>
                </div>
              ) : null}
              {s.version_detail?.effective_from ? (
                <div>
                  <dt>{t("version")}</dt>
                  <dd>{t("versionValue", { n: s.version_detail.number, date: formatDate(s.version_detail.effective_from, locale) })}</dd>
                </div>
              ) : null}
            </dl>
          </section>
          {s.sources?.length ? (
            <section className="card pad">
              <h2>{t("sources")}</h2>
              <ul className="sd-sources">
                {s.sources.map((x, i) => (
                  <li key={x.id ?? i}>
                    {x.url ? (
                      <a href={x.url} target="_blank" rel="noopener noreferrer">
                        {x.title || x.url}
                      </a>
                    ) : (
                      <span>{x.title}</span>
                    )}
                    <small className="muted">{[x.type === "official" ? t("officialSource") : t("secondarySource"), x.retrieved_on ? t("retrieved", { date: formatDate(x.retrieved_on, locale) }) : null].filter(Boolean).join(" · ")}</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      {related.length ? (
        <section aria-labelledby="sd-rel" className="sd-related">
          <h2 id="sd-rel">{t("related")}</h2>
          <ul className="sd-rel-list">
            {related.map((x) => (
              <li key={x.id}>
                <Link href={`/services/${encodeURIComponent(x.id)}`}>{pick(x.name, locale)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="note">
        <Icon name="alert" size={14} /> {ts("note")}
      </p>
    </div>
  );
}
