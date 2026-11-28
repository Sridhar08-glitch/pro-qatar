"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { DocumentSlot } from "@/lib/api/types";
import { requestTitle } from "@/lib/api/types";
import { daysLeft, formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useBadges, useRequestsList, useSlots, useUpdates } from "./hooks";
import { Chip, EmptyBlock, ErrorBlock, Foot, Ico, PageHead, SkeletonView, urgOf } from "./ui";
import { typesOf, UploadSheet } from "./UploadSheet";

export function Subnav({ current }: { current: "requests" | "updates" }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const b = useBadges();
  return (
    <div className="seg subnav" role="navigation" aria-label={t("req.inbox")}>
      <Link href="/me/requested-documents" aria-current={current === "requests" ? "page" : undefined}>
        {t("nav.requests")}
        {b.todo ? <i className="badge inl">{formatNumber(b.todo, locale)}</i> : null}
      </Link>
      <Link href="/me/updates" aria-current={current === "updates" ? "page" : undefined}>
        {t("nav.updatesShort")}
        {b.newUpdates ? <i className="badge inl">{formatNumber(b.newUpdates, locale)}</i> : null}
      </Link>
    </div>
  );
}

export function DueChip({ iso }: { iso: string }) {
  const t = useTranslations("personal");
  const d = daysLeft(iso);
  const u = urgOf(d);
  return <Chip tone={u.k === "ok" ? "plain" : u.k}>{d < 0 ? t("due.overdue", { n: -d }) : d === 0 ? t("due.today") : t("due.in", { n: d })}</Chip>;
}

const TONE: Record<string, "ok" | "warn" | "bad" | "info"> = { requested: "warn", uploaded: "info", under_review: "info", approved: "ok", rejected: "bad", waived: "ok" };

export function SlotStatusChip({ status }: { status: string }) {
  const ts = useTranslations("status.document");
  return <Chip tone={TONE[status] ?? "info"}>{ts(status as "requested")}</Chip>;
}

/** Text a reviewer gave when rejecting a document (localized object or plain string). */
export function rejectionText(slot: DocumentSlot, locale: Locale): string {
  const r = slot.rejection;
  if (!r) return "";
  const text = typeof r.text === "string" ? r.text : pick(r.text, locale);
  return text || r.reason;
}

/** Requested documents: everything staff or a government update asked for, with camera or file upload, progress, checks and one-tap re-upload. */
export function RequestedDocuments({ transport }: { transport?: UploadTransport }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const slots = useSlots();
  const requests = useRequestsList();
  const updates = useUpdates();
  const [filter, setFilter] = useState<"todo" | "prog" | "done">("todo");
  const [target, setTarget] = useState<DocumentSlot | null>(null);
  const by = {
    todo: (s: DocumentSlot) => s.status === "requested" || s.status === "rejected",
    prog: (s: DocumentSlot) => s.status === "uploaded" || s.status === "under_review",
    done: (s: DocumentSlot) => s.status === "approved" || s.status === "waived",
  };
  const list = slots.data ?? [];
  const count = (k: keyof typeof by) => list.filter(by[k]).length;
  const shown = list.filter(by[filter]).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const forLabel = (s: DocumentSlot): string => {
    const r = s.request ? requests.data?.find((x) => x.ref === s.request) : undefined;
    const u = s.update_id ? updates.data?.find((x) => x.id === s.update_id) : undefined;
    const what = r ? pick(requestTitle(r), locale) : u ? pick(u.title, locale) : s.source === "staff" ? t("req.fromTeam") : "";
    return [what, s.subject.name, s.request].filter(Boolean).join(" · ");
  };
  const open = (s: DocumentSlot) => setTarget(s);
  return (
    <>
      <PageHead title={t("req.title")} lead={t("req.lead")} />
      <Subnav current="requests" />
      <div className="seg" role="tablist" aria-label={t("common.filter")} style={{ marginTop: 12 }}>
        {(["todo", "prog", "done"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={filter === k} onClick={() => setFilter(k)}>
            {t(`req.filter.${k}`)} ({formatNumber(count(k), locale)})
          </button>
        ))}
      </div>
      <div className="stack" style={{ marginTop: 14 }}>
        {slots.isLoading ? <SkeletonView label={t("common.loading")} /> : null}
        {slots.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void slots.refetch()} /> : null}
        {slots.isSuccess && shown.length === 0 ? (
          <EmptyBlock
            icon={filter === "todo" ? "check-circle" : "file"}
            tone="ok"
            title={filter === "todo" ? t("req.emptyTodoTitle") : t("req.emptyTitle")}
            text={filter === "todo" ? t("req.emptyTodoText") : t("req.emptyText")}
          />
        ) : null}
        {shown.map((s) => {
          const todo = by.todo(s);
          const rejected = s.status === "rejected";
          const tone = s.status === "approved" ? "ok" : rejected ? "bad" : s.status === "requested" ? "warn" : "info";
          return (
            <article key={s.id} className="card rq" aria-label={pick(s.name, locale)} data-testid={`slot-${s.id}`}>
              <div className="row">
                <Ico name={s.status === "approved" ? "check-circle" : rejected ? "alert" : "file"} tone={tone} />
                <div className="grow">
                  <div className="t">{pick(s.name, locale)}</div>
                  <div className="s">{forLabel(s)}</div>
                </div>
                <SlotStatusChip status={s.status} />
              </div>
              {todo && s.due_date ? (
                <div className="row wrap" style={{ gap: 8 }}>
                  <DueChip iso={s.due_date} />
                  <span className="small muted">{t("req.due", { date: formatDate(s.due_date, locale) })}</span>
                </div>
              ) : null}
              {s.note && todo ? <p className="small">{s.note}</p> : null}
              {rejected ? (
                <div className="banner bad" style={{ margin: 0 }}>
                  <span className="ic">
                    <Icon name="alert" size={20} />
                  </span>
                  <div className="grow">
                    <b>{t("req.whyRejected")}</b>
                    <span>{rejectionText(s, locale)}</span>
                  </div>
                </div>
              ) : null}
              {todo ? (
                <>
                  <p className="small muted">{t("req.hint", { types: typesOf(s), mb: formatNumber(s.max_size_mb || 10, locale) })}</p>
                  <div className="actions rq-actions">
                    {rejected ? (
                      <button type="button" className="btn primary" onClick={() => open(s)}>
                        <Icon name="refresh" size={18} /> {t("req.reupload")}
                      </button>
                    ) : (
                      <button type="button" className="btn primary" onClick={() => open(s)}>
                        <Icon name="upload" size={18} /> {t("req.upload")}
                      </button>
                    )}
                    <button type="button" className="btn ghost" onClick={() => open(s)}>
                      <Icon name="file" size={18} /> {t("req.chooseFile")}
                    </button>
                  </div>
                </>
              ) : null}
              {(s.status === "uploaded" || s.status === "under_review") && (
                <div className="small muted">
                  {s.status === "uploaded" ? t("req.receivedNote") : t("req.reviewNote")}
                  {s.uploaded_at ? ` · ${formatDate(s.uploaded_at, locale)}` : ""}
                </div>
              )}
              {s.status === "approved" ? <div className="small" style={{ color: "var(--ok)", fontWeight: 600 }}>{t("req.approved", { date: formatDate(s.reviewed_at, locale) })}</div> : null}
              {s.status === "waived" ? <div className="small muted">{t("req.waived")}</div> : null}
            </article>
          );
        })}
      </div>
      <p className="tiny muted" style={{ marginTop: 14 }}>{t("req.privacy")}</p>
      <Foot />
      {target ? <UploadSheet slot={target} forLabel={forLabel(target)} onClose={() => setTarget(null)} transport={transport} /> : null}
    </>
  );
}

