"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { DocumentSlot } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import * as p from "./api";
import type { GovUpdate } from "./api";
import { useCat, useDismissedUpdates, useSlots, useUpdates } from "./hooks";
import { DueChip, SlotStatusChip, Subnav } from "./RequestedDocuments";
import { Chip, EmptyBlock, ErrorBlock, Foot, PageHead, SkeletonView } from "./ui";
import { UploadSheet } from "./UploadSheet";

function Changes({ id }: { id: number }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { cat } = useCat();
  const q = useQuery({ queryKey: ["update", id], queryFn: ({ signal }) => p.getUpdate(id, signal) });
  const svcName = (sid: string) => pick(cat?.services.find((s) => s.id === sid)?.name, locale) || sid;
  const docName = (code: string) => pick(cat?.document_types.find((d) => d.code === code)?.name, locale) || code;
  if (q.isLoading) return <p className="small muted" role="status">{t("common.loading")}</p>;
  const changes = q.data?.changes ?? [];
  if (changes.length === 0) return <p className="small muted">{t("upd.noChanges")}</p>;
  return (
    <ul className="hint-list" aria-label={t("upd.changes")}>
      {changes.map((c, i) => (
        <li key={i}>
          <b>{svcName(c.service)}</b>
          {c.suspended ? ` · ${t("upd.suspended")}` : ""}
          {(c.documents ?? []).map((d, j) => (
            <div key={j} className="small">
              {d.action === "add" ? t("upd.docAdded", { name: docName(d.document_type) }) : t("upd.docRemoved", { name: docName(d.document_type) })}
            </div>
          ))}
          {c.gov_fee_estimate_minor !== null && c.gov_fee_estimate_minor !== undefined ? <div className="small">{t("upd.feeChanged")}</div> : null}
          {c.days_min !== null && c.days_max !== null && c.days_min !== undefined ? <div className="small">{t("upd.daysChanged", { min: c.days_min, max: c.days_max })}</div> : null}
        </li>
      ))}
    </ul>
  );
}

function UpdateCard({ u, slot, onUpload }: { u: GovUpdate; slot?: DocumentSlot; onUpload: (s: DocumentSlot) => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const { cat } = useCat();
  const [details, setDetails] = useState(false);
  const read = useMutation({
    mutationFn: () => p.markUpdateRead(u.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["updates"] });
      toast.success(t("upd.markedRead"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const dismiss = useMutation({
    mutationFn: () => (u.dismissed ? p.restoreUpdate(u.id) : p.dismissUpdate(u.id)),
    onSuccess: () => {
      for (const k of ["updates", "updates-dismissed"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(u.dismissed ? t("upd.restored") : t("upd.dismissedToast"));
    },
    onError: () => toast.error(t("common.failed")),
  });
  const needsDoc = !!slot && (slot.status === "requested" || slot.status === "rejected");
  const affects = u.services.map((id) => pick(cat?.services.find((s) => s.id === id)?.name, locale)).filter(Boolean).slice(0, 3);
  return (
    <article className={`card upd ${u.read ? "" : "new"}`} aria-label={pick(u.title, locale)} data-testid={`update-${u.id}`}>
      <div className="row wrap" style={{ gap: 6 }}>
        <Chip tone="gold" plain>{u.authority.code}</Chip>
        <span className="small muted">{pick(u.authority.name, locale)}</span>
        <span className="grow" />
        {u.read ? null : <Chip tone="info">{t("upd.new")}</Chip>}
      </div>
      <h3>{pick(u.title, locale)}</h3>
      <div className="row wrap" style={{ marginTop: -4, gap: 14 }}>
        <div className="small muted">{t("upd.whatChanged")}</div>
        <span className="grow" />
        <button type="button" className="linkish" aria-expanded={details} onClick={() => setDetails((v) => !v)} style={{ marginBlock: -13 }}>
          {details ? t("upd.hideDetails") : t("upd.details")}
        </button>
        {u.source_url ? (
          <a className="linkish" href={u.source_url} target="_blank" rel="noopener noreferrer" style={{ marginBlock: -13 }}>
            {t("upd.source")}
          </a>
        ) : null}
      </div>
      <p>{pick(u.body, locale)}</p>
      <dl className="facts">
        <div>
          <dt>{t("upd.effective")}</dt>
          <dd>{u.effective_date ? formatDate(u.effective_date, locale) : t("upd.none")}</dd>
        </div>
        <div>
          <dt>{t("upd.deadline")}</dt>
          <dd>
            {u.client_deadline ? (
              <>
                {formatDate(u.client_deadline, locale)} <DueChip iso={u.client_deadline} />
              </>
            ) : (
              t("upd.none")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("upd.affects")}</dt>
          <dd>{affects.length ? affects.join(", ") : t("upd.you")}</dd>
        </div>
      </dl>
      {details ? <Changes id={u.id} /> : null}
      <div className="actions">
        {needsDoc && slot ? (
          <button type="button" className="btn primary" onClick={() => { if (!u.read) read.mutate(); onUpload(slot); }}>
            <Icon name="upload" size={18} /> {t("req.uploadNow")}
          </button>
        ) : slot ? (
          <span className="row">
            <SlotStatusChip status={slot.status} />
            <span className="small muted">{t("upd.yourDocument")}</span>
          </span>
        ) : u.read ? null : (
          <button type="button" className="btn soft" onClick={() => read.mutate()} disabled={read.isPending}>
            <Icon name="check" size={18} /> {t("upd.gotIt")}
          </button>
        )}
        <Link className="btn ghost" href="/me/messages">
          <Icon name="chat" size={18} /> {t("upd.askUs")}
        </Link>
        {!needsDoc ? (
          <button type="button" className="btn ghost" onClick={() => dismiss.mutate()} disabled={dismiss.isPending} data-testid={`dismiss-${u.id}`}>
            <Icon name={u.dismissed ? "refresh" : "x"} size={18} /> {u.dismissed ? t("upd.restore") : t("upd.dismiss")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

/** Government updates feed: what changed, who it affects, the deadline, and the document request it created ("Upload now") or "Got it". */
export function Updates({ transport }: { transport?: UploadTransport }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("personal");
  const updates = useUpdates();
  const slots = useSlots();
  const [f, setF] = useState<"all" | "action" | "info" | "dismissed">("all");
  const dismissed = useDismissedUpdates(f === "dismissed");
  const [target, setTarget] = useState<DocumentSlot | null>(null);
  const slotOf = (u: GovUpdate) => (slots.data ?? []).find((s) => s.update_id === u.id);
  const list = (f === "dismissed" ? (dismissed.data ?? []) : updates.data ?? []).filter((u) => (f === "all" || f === "dismissed" ? true : f === "action" ? !!slotOf(u) || u.open_documents > 0 : !slotOf(u) && u.open_documents === 0));
  return (
    <>
      <PageHead title={t("upd.title")} lead={t("upd.lead")} />
      <Subnav current="updates" />
      <div className="seg" role="tablist" aria-label={t("common.filter")} style={{ marginTop: 12 }}>
        {(["all", "action", "info", "dismissed"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={f === k} onClick={() => setF(k)}>
            {t(`upd.filter.${k}`)}
          </button>
        ))}
      </div>
      <div className="stack" style={{ marginTop: 14 }}>
        {updates.isLoading ? <SkeletonView label={t("common.loading")} /> : null}
        {updates.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void updates.refetch()} /> : null}
        {(f === "dismissed" ? dismissed.isSuccess : updates.isSuccess) && list.length === 0 ? <EmptyBlock icon="flag" title={f === "dismissed" ? t("upd.noDismissed") : t("upd.emptyTitle")} text={f === "dismissed" ? t("upd.noDismissedText") : t("upd.emptyText")} /> : null}
        {list.map((u) => (
          <UpdateCard key={u.id} u={u} slot={slotOf(u)} onUpload={setTarget} />
        ))}
      </div>
      <p className="tiny muted" style={{ marginTop: 14 }}>{t("upd.disclaimer")}</p>
      <Foot />
      {target ? <UploadSheet slot={target} forLabel={pick((updates.data ?? []).find((u) => u.id === target.update_id)?.title, locale)} onClose={() => setTarget(null)} transport={transport} /> : null}
    </>
  );
}
