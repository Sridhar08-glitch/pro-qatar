"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { CataloguePayload } from "@/lib/api/types";
import { normalizeText } from "@/lib/catalogue/filter";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import type { PublicUpdate } from "./api";
import { useSiteCatalogue, usePublicUpdates } from "./hooks";
import { isNewUpdate } from "./lib";
import { AuthChip, SecHead } from "./parts";
import { DialogClose, SiteDialog } from "./SiteDialog";
import { useQuote } from "./quote";

const TYPES = new Set(["new_document", "document_removed", "fee_change", "process_change", "deadline", "service_suspended"]);

function useUpdateView() {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.updates");
  const { byId } = useSiteCatalogue();
  const today = new Date().toISOString().slice(0, 10);
  return {
    locale,
    t,
    serviceNames: (u: PublicUpdate) => u.services.map((id) => ({ id, name: pick(byId.get(id)?.name, locale) })).filter((x) => x.name),
    effective: (u: PublicUpdate) => {
      if (!u.effective_date) return null;
      const past = u.effective_date < today;
      const soon = !past && Date.parse(u.effective_date) - Date.parse(today) <= 14 * 86_400_000;
      return { tone: past ? "plain" : soon ? "warn" : "info", text: past ? t("inForce", { date: formatDate(u.effective_date, locale) }) : t("effective", { date: formatDate(u.effective_date, locale) }) };
    },
    checkNote: (u: PublicUpdate) => `${t("checkNote")} ${pick(u.title, locale)}`,
  };
}

/** The demo's "What changes for your documents" list, built from the real per-service changes (GET /public/updates/, API_CONTRACT 17.12). */
export function WhatChanges({ update }: { update: PublicUpdate }) {
  const v = useUpdateView();
  const changes = update.changes ?? [];
  const hasDocs = changes.some((c) => c.documents.length > 0);
  return (
    <section className="upd-chg" aria-labelledby={`upd-chg-${update.id}`}>
      <h4 id={`upd-chg-${update.id}`}>{v.t("whatChanges")}</h4>
      {changes.map((c) => {
        const range = c.days ? (c.days.min != null && c.days.max != null && c.days.min !== c.days.max ? `${c.days.min} to ${c.days.max}` : String(c.days.max ?? c.days.min ?? "")) : "";
        return (
          <div className="upd-chg-svc" key={c.service} data-testid="upd-change">
            {changes.length > 1 || c.suspended || range || c.extra_step ? (
              <p className="small">
                <Link href={`/services/${encodeURIComponent(c.service)}`}>
                  <b>{pick(c.name, v.locale)}</b>
                </Link>
                {c.suspended ? <span className="chip bad plain">{v.t("suspendedService")}</span> : null}
                {range ? <span className="muted"> · {v.t("newDuration", { range })}</span> : null}
                {c.extra_step ? <span className="muted"> · {v.t("extraStep", { text: pick(c.extra_step, v.locale) })}</span> : null}
              </p>
            ) : null}
            {c.documents.length ? (
              <ul className="dchg">
                {c.documents.map((d) => (
                  <li className={d.action === "add" ? "add" : "drop"} key={`${d.action}-${d.document_type}`}>
                    <b>{d.action === "add" ? v.t("docAdded") : v.t("docRemoved")}</b>
                    <span>
                      {pick(d.name, v.locale) || d.document_type}
                      {d.action === "add" ? <em className="muted"> ({d.required ? v.t("docRequired") : v.t("docOptional")})</em> : null}
                      {d.instructions && pick(d.instructions, v.locale) ? <small className="muted"> {pick(d.instructions, v.locale)}</small> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
      {!hasDocs ? <p className="muted small">{v.t("noDocChanges")}</p> : null}
    </section>
  );
}

export function UpdateDialog({ update, onClose }: { update: PublicUpdate | null; onClose: () => void }) {
  const v = useUpdateView();
  const q = useQuote();
  if (!update) return null;
  const eff = v.effective(update);
  const names = v.serviceNames(update);
  const firstService = update.services[0];
  return (
    <SiteDialog open onClose={onClose} label={v.t("dialogLabel")}>
      <div className="dlg-h">
        <div className="row wrap">
          {update.authority ? <AuthChip code={update.authority.code} name={pick(update.authority.name, v.locale)} /> : null}
          {isNewUpdate(update.published_at) ? <span className="chip ok">{v.t("new")}</span> : null}
          {TYPES.has(update.type) ? <span className="chip plain">{v.t(`types.${update.type}`)}</span> : null}
        </div>
        <DialogClose onClick={onClose} />
      </div>
      <h3 className="upd-h">{pick(update.title, v.locale)}</h3>
      <p className="muted small">
        {[
          update.authority ? pick(update.authority.name, v.locale) : null,
          update.published_at ? v.t("published", { date: formatDate(update.published_at, v.locale) }) : null,
          update.effective_date ? v.t("effective", { date: formatDate(update.effective_date, v.locale) }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>{pick(update.body, v.locale)}</p>
      <dl className="det-fees">
        {update.client_deadline ? (
          <div>
            <dt>{v.t("deadline")}</dt>
            <dd>{formatDate(update.client_deadline, v.locale)}</dd>
          </div>
        ) : null}
        {update.reference_no ? (
          <div>
            <dt>{v.t("reference")}</dt>
            <dd dir="ltr">{update.reference_no}</dd>
          </div>
        ) : null}
        {eff && update.effective_date ? (
          <div>
            <dt>{v.t("effectiveLabel")}</dt>
            <dd>{formatDate(update.effective_date, v.locale)}</dd>
          </div>
        ) : null}
      </dl>
      {update.source_url ? (
        <p>
          <a href={update.source_url} target="_blank" rel="noopener noreferrer">
            {v.t("officialSource")}
          </a>
        </p>
      ) : null}
      <WhatChanges update={update} />
      {names.length ? (
        <>
          <h4>{v.t("affected")}</h4>
          <ul className="upd-svcs">
            {names.map((s) => (
              <li key={s.id}>
                <Link href={`/services/${encodeURIComponent(s.id)}`} onClick={onClose}>
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="tiny muted">{v.t("confirmNote")}</p>
      <div className="row end wrap">
        <button className="btn ghost" type="button" onClick={onClose}>
          {v.t("close")}
        </button>
        <button
          className="btn primary"
          type="button"
          data-autofocus=""
          onClick={() => {
            onClose();
            q.openQuote({ svc: firstService, note: v.checkNote(update) });
          }}
        >
          {v.t("check")}
        </button>
      </div>
    </SiteDialog>
  );
}

/** Section 3: public government updates (GET /public/updates/): search, authority filter, new only, details dialog and "Check if this affects me". */
export function UpdatesSection({ initialUpdates, initialCatalogue, limit, standalone }: { initialUpdates: PublicUpdate[] | null; initialCatalogue: CataloguePayload | null; limit?: number; standalone?: boolean }) {
  const t = useTranslations("site.updates");
  const v = useUpdateView();
  const q = useQuote();
  useSiteCatalogue(initialCatalogue);
  const { data, isPending, isError, refetch } = usePublicUpdates(initialUpdates);
  const [text, setText] = useState("");
  const [auth, setAuth] = useState("all");
  const [onlyNew, setOnlyNew] = useState(false);
  const [open, setOpen] = useState<PublicUpdate | null>(null);
  const all = useMemo(() => (data ?? []).filter((u) => u.is_public !== false), [data]);
  const auths = useMemo(() => [...new Set(all.map((u) => u.authority?.code).filter((x): x is string => !!x))], [all]);
  const list = useMemo(() => {
    const words = normalizeText(text).split(/\s+/).filter(Boolean);
    return all.filter((u) => {
      if (auth !== "all" && u.authority?.code !== auth) return false;
      if (onlyNew && !isNewUpdate(u.published_at)) return false;
      if (!words.length) return true;
      const hay = normalizeText([u.title.en, u.title.ar, u.body.en, u.body.ar, u.authority?.code ?? "", u.authority?.name.en ?? "", u.authority?.name.ar ?? "", u.reference_no ?? "", v.serviceNames(u).map((s) => s.name).join(" ")].join(" "));
      return words.every((w) => hay.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, auth, onlyNew, text, v.locale]);
  const shown = limit ? list.slice(0, limit) : list;
  const reset = () => {
    setText("");
    setAuth("all");
    setOnlyNew(false);
  };
  return (
    <div className="wrap">
      <SecHead as={standalone ? "h1" : "h2"} eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
      {all.length > 0 ? (
        <>
          <div className="upd-bar rv">
            <div className="search">
              <Icon name="search" size={18} />
              <input className="input" id="updQ" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchLabel")} />
            </div>
            <div className="seg" role="group" aria-label={t("authority")}>
              <button type="button" aria-pressed={auth === "all"} onClick={() => setAuth("all")}>
                {t("all")}
              </button>
              {auths.map((a) => (
                <button key={a} type="button" aria-pressed={auth === a} onClick={() => setAuth(a)}>
                  {a}
                </button>
              ))}
            </div>
            <button className="tgl" type="button" aria-pressed={onlyNew} onClick={() => setOnlyNew((x) => !x)}>
              <Icon name="bell" size={16} />
              {t("newOnly")}
            </button>
          </div>
          <p className="muted small" id="updCount" aria-live="polite">
            {t("count", { n: list.length, total: all.length })}
          </p>
        </>
      ) : null}
      <div className="upd-grid" id="updList">
        {shown.map((u) => {
          const eff = v.effective(u);
          const names = v.serviceNames(u);
          return (
            <article className="upd-card" key={u.id}>
              <div className="upd-top">
                {u.authority ? <AuthChip code={u.authority.code} name={pick(u.authority.name, v.locale)} /> : null}
                {isNewUpdate(u.published_at) ? <span className="chip ok">{t("new")}</span> : null}
                {eff ? <span className={`chip ${eff.tone}`}>{eff.text}</span> : null}
              </div>
              <h3>{pick(u.title, v.locale)}</h3>
              <p>{pick(u.body, v.locale)}</p>
              {names.length ? (
                <ul className="upd-svcs">
                  {names.slice(0, 4).map((s) => (
                    <li key={s.id}>{s.name}</li>
                  ))}
                </ul>
              ) : null}
              <div className="upd-act">
                <button className="btn primary sm" type="button" onClick={() => q.openQuote({ svc: u.services[0], note: v.checkNote(u) })}>
                  {t("check")}
                </button>
                <button className="btn ghost sm" type="button" onClick={() => setOpen(u)}>
                  {t("details")}
                </button>
              </div>
            </article>
          );
        })}
        {isPending ? <p className="muted">{t("loading")}</p> : null}
        {isError && !all.length ? (
          <div className="empty big">
            <Icon name="alert" size={32} />
            <b>{t("errorTitle")}</b>
            <button className="btn primary" type="button" onClick={() => void refetch()}>
              {t("retry")}
            </button>
          </div>
        ) : null}
        {!isPending && !isError && all.length === 0 ? (
          <div className="empty big">
            <Icon name="bell" size={32} />
            <b>{t("noneTitle")}</b>
            <p>{t("noneText")}</p>
          </div>
        ) : null}
        {all.length > 0 && list.length === 0 ? (
          <div className="empty big">
            <Icon name="bell" size={32} />
            <b>{t("noMatch")}</b>
            <button className="btn primary" type="button" onClick={reset}>
              {t("clearFilters")}
            </button>
          </div>
        ) : null}
      </div>
      {limit && list.length > limit ? (
        <div className="center-row">
          <Link className="btn ghost" href="/updates">
            {t("seeAll", { n: list.length })}
          </Link>
        </div>
      ) : null}
      <UpdateDialog update={open} onClose={() => setOpen(null)} />
    </div>
  );
}
