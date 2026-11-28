"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { isApiError } from "@/lib/api/errors";
import type { DocumentSlot } from "@/lib/api/types";
import { formatFileSize } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { UPLOAD_RULES } from "@/config/constants";
import { safeFileName, validateFile, type RejectCode } from "@/lib/upload/validate";
import { useCompany } from "../CompanyProvider";
import { CDialog, Chip, EmptyBlock, ErrorBlock, dayTone, LoadingBlock, PageHead, Seg, useFmt } from "../kit";
import { uploadSlotFiles, useInvalidateSlots, useRejectionReasons, useSlots, useUpdates } from "./api";
import { groupSlots, isDone, isReview, slotCounts, slotFilter, type SlotFilter } from "./logic";

const STATUS_TONE: Record<string, "warn" | "info" | "ok" | "bad" | "plain"> = { requested: "warn", uploaded: "info", under_review: "info", approved: "ok", rejected: "bad", waived: "plain" };

export function SlotStatusChip({ status }: { status: string }) {
  const t = useTranslations("company.inbox.rd.status");
  return <Chip tone={STATUS_TONE[status] ?? "plain"}>{t(status)}</Chip>;
}
export function DueChip({ iso }: { iso: string | null }) {
  const t = useTranslations("company.inbox.rd");
  const f = useFmt();
  if (!iso) return <Chip tone="plain">{t("noDeadline")}</Chip>;
  const d = f.daysLeft(iso);
  return <Chip tone={dayTone(d)}>{d < 0 ? t("overdue", { days: f.dword(-d) }) : t("dueIn", { days: f.dword(d) })}</Chip>;
}

/** One requested document (demo .rdrow). `onUpload` opens the upload dialog. */
export function SlotRow({ d, onUpload, reasonName }: { d: DocumentSlot; onUpload: (d: DocumentSlot) => void; reasonName: (code: string) => string }) {
  const t = useTranslations("company.inbox.rd");
  const f = useFmt();
  const reason = d.rejection ? (d.rejection.text && typeof d.rejection.text !== "string" ? f.L(d.rejection.text) : (d.rejection.text as string) || reasonName(d.rejection.reason)) : "";
  return (
    <div className={`rdrow ${d.status}`} data-testid={`slot-${d.id}`}>
      <div className="rdmain">
        <b>{f.L(d.name)}</b>
        <small>
          {d.subject.name ? `${d.subject.name} · ` : ""}
          {d.required ? t("required") : t("optional")}
          {d.note ? ` · ${d.note}` : ""}
        </small>
        {d.instructions && f.L(d.instructions) ? <small>{f.L(d.instructions)}</small> : null}
        {d.status === "rejected" ? (
          <div className="rej">
            <Icon name="alert" size={16} />
            <span>
              <b>{t("whyRejected")} </b>
              {reason || reasonName(d.rejection?.reason ?? "")}
            </span>
          </div>
        ) : null}
        {d.status === "waived" && d.waived_reason ? <small>{t("waivedBecause", { reason: d.waived_reason })}</small> : null}
        {d.template_url ? (
          <a className="small" href={d.template_url} target="_blank" rel="noopener noreferrer">
            {t("template")}
          </a>
        ) : null}
      </div>
      <div className="rdmeta">
        {isDone(d) ? null : <DueChip iso={d.due_date} />}
        <SlotStatusChip status={d.status} />
      </div>
      <div className="rdact">
        {d.status === "requested" ? (
          <Button size="sm" icon="upload" onClick={() => onUpload(d)}>
            {t("upload")}
          </Button>
        ) : d.status === "rejected" ? (
          <Button size="sm" icon="refresh" onClick={() => onUpload(d)}>
            {t("reupload")}
          </Button>
        ) : d.current_file ? (
          <span className="small muted">{t("fileSent", { name: d.current_file.name })}</span>
        ) : null}
      </div>
    </div>
  );
}

interface Pick {
  id: string;
  file: File;
  name: string;
  size: number;
  error?: RejectCode;
}
let seq = 0;

/** Upload dialog (demo uploadDialog): drag and drop, several files, camera on phones, PDF/JPG/PNG up to 10 MB, per-file check, progress, sent state. */
export function UploadDialog({ slot, onClose }: { slot: DocumentSlot | null; onClose: () => void }) {
  const t = useTranslations("company.inbox.upload");
  const tu = useTranslations("upload");
  const locale = useLocale() as Locale;
  const f = useFmt();
  const toast = useToast();
  const { companyId } = useCompany();
  const invalidate = useInvalidateSlots();
  const reasons = useRejectionReasons();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [phase, setPhase] = useState<"pick" | "uploading" | "checking" | "done">("pick");
  const [progress, setProgress] = useState(0);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    setPicks([]);
    setPhase("pick");
    setProgress(0);
    setServerErr(null);
    return () => abort.current?.abort();
  }, [slot?.id]);
  if (!slot) return null;
  const maxFiles = 10;
  const add = async (list: FileList | File[]) => {
    setServerErr(null);
    const next: Pick[] = [];
    for (const file of Array.from(list)) {
      const v = await validateFile(file, { maxBytes: Math.min(UPLOAD_RULES.maxBytes, slot.max_size_mb * 1024 * 1024) });
      next.push({ id: `p${++seq}`, file, name: safeFileName(file.name), size: file.size, error: v.ok ? undefined : v.code });
    }
    setPicks((p) => [...p, ...next].slice(0, maxFiles));
  };
  const good = picks.filter((p) => !p.error);
  const reasonName = (code: string) => f.L(reasons.data?.find((r) => r.code === code)?.name) || code;
  const send = async () => {
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase("uploading");
    setServerErr(null);
    try {
      await uploadSlotFiles(slot.id, good.map((p) => p.file), { progress: setProgress, checking: () => setPhase("checking"), signal: ctl.signal, companyId });
      setPhase("done");
      toast.success(t("sentToast", { name: f.L(slot.name) }));
      invalidate();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setPhase("pick");
      setServerErr(isApiError(e) ? e.message : t("failed"));
    }
  };
  const reasonText = (code: RejectCode) => tu(`reason.${code}`);
  return (
    <CDialog
      open
      onClose={onClose}
      title={t("title", { name: f.L(slot.name) })}
      footer={
        phase === "done" ? (
          <Button onClick={onClose}>{t("done")}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button disabled={phase !== "pick" || good.length === 0} onClick={() => void send()}>
              {t("send")}
            </Button>
          </>
        )
      }
    >
      {slot.status === "rejected" ? (
        <div className="note bad" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={18} />
          <div>
            <b>{t("previousRejected")}</b>
            {slot.rejection ? (typeof slot.rejection.text === "string" && slot.rejection.text ? slot.rejection.text : slot.rejection.text && typeof slot.rejection.text !== "string" ? f.L(slot.rejection.text) : reasonName(slot.rejection.reason)) : null}
          </div>
        </div>
      ) : null}
      {phase === "checking" || phase === "uploading" ? (
        <div className="checking" role="status" aria-live="polite">
          <span className="spin" aria-hidden="true" />
          <b>{phase === "checking" ? t("checking") : t("uploading", { percent: f.num(Math.round(progress * 100)) })}</b>
          <div className="bar" style={{ width: "100%" }}>
            <i style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      ) : phase === "done" ? (
        <div className="done-hero" style={{ padding: 12 }}>
          <svg className="stamp-ok" viewBox="0 0 84 84" aria-hidden="true">
            <circle cx="42" cy="42" r="38" fill="var(--ok-bg)" stroke="var(--ok)" strokeWidth="3" />
            <path d="m28 43 10 10 19-21" fill="none" stroke="var(--ok)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 style={{ fontSize: 22 }}>{t("sentTitle")}</h2>
          <p className="muted">{t("sentText")}</p>
        </div>
      ) : (
        <div>
          <p className="muted small" style={{ marginBottom: 12 }}>
            {slot.request ? `${slot.request} · ` : ""}
            {slot.subject.name ? `${slot.subject.name} · ` : ""}
            {slot.due_date ? t("due", { date: f.date(slot.due_date) }) : t("noDeadline")}
          </p>
          <label
            className={`drop${over ? " over" : ""}`}
            tabIndex={0}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
            onDragEnter={(e) => (e.preventDefault(), setOver(true))}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void add(e.dataTransfer.files);
            }}
          >
            <Icon name="upload" size={28} />
            <b>{t("drop")}</b>
            <span className="small muted">{t("hint", { size: slot.max_size_mb })}</span>
            <input ref={input} type="file" hidden multiple data-testid="file-input" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => (void add(e.target.files ?? []), (e.target.value = ""))} />
          </label>
          <div className="row wrap" style={{ marginTop: 10 }}>
            <Button variant="ghost" size="sm" icon="file" onClick={() => input.current?.click()}>
              {t("choose")}
            </Button>
            <label className="btn ghost sm cam" tabIndex={0}>
              <Icon name="eye" size={15} />
              {t("camera")}
              <input type="file" hidden accept="image/*" capture="environment" data-testid="camera-input" onChange={(e) => (void add(e.target.files ?? []), (e.target.value = ""))} />
            </label>
          </div>
          <div className="note" style={{ marginTop: 14 }}>
            <Icon name="eye" size={18} />
            <div>
              <b>{t("tipTitle")}</b>
              {t("tipText")}
            </div>
          </div>
          <div className="docs-need" style={{ marginTop: 14 }} aria-live="polite">
            {picks.map((p) => (
              <div className={`dn-i${p.error ? " bad" : " ok"}`} key={p.id} data-testid="picked-file">
                <span className="st">
                  <Icon name={p.error ? "alert" : "check"} size={14} />
                </span>
                <div className="grow">
                  <b>{p.name}</b>
                  <div className="small muted">{p.error ? <span style={{ color: "var(--bad)" }}>{reasonText(p.error)}</span> : t("ready")}</div>
                </div>
                <span className="small muted">{formatFileSize(p.size, locale)}</span>
                <Button variant="ghost" size="sm" aria-label={t("remove", { name: p.name })} onClick={() => setPicks((x) => x.filter((y) => y.id !== p.id))}>
                  <Icon name="x" size={14} />
                </Button>
              </div>
            ))}
          </div>
          <div className="err" role="alert" style={{ marginTop: 8 }}>
            {serverErr}
          </div>
        </div>
      )}
    </CDialog>
  );
}

export function RequestedDocsPage() {
  const t = useTranslations("company.inbox.rd");
  const f = useFmt();
  const [filter, setFilter] = useState<SlotFilter>("all");
  const [by, setBy] = useState<"request" | "update">("request");
  const [up, setUp] = useState<DocumentSlot | null>(null);
  const slotsQ = useSlots();
  const updates = useUpdates();
  const reasons = useRejectionReasons();
  const slots = slotsQ.data ?? [];
  const c = slotCounts(slots);
  const shown = slots.filter(slotFilter(filter));
  const groups = groupSlots(shown, by);
  const reasonName = (code: string) => f.L(reasons.data?.find((r) => r.code === code)?.name) || code;
  const opts: { id: SlotFilter; label: string; n: number }[] = [
    { id: "all", label: t("f.all"), n: slots.length },
    { id: "todo", label: t("f.todo"), n: c.todo },
    { id: "review", label: t("f.review"), n: slots.filter(isReview).length },
    { id: "approved", label: t("f.approved"), n: c.approved },
  ];
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")}>
        <Button href="/company/updates" variant="ghost" icon="globe">
          {t("toUpdates")}
        </Button>
      </PageHead>
      <div className="kpis" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))", marginBottom: 18 }}>
        {[
          { l: t("kpi.todo"), v: c.todo, s: c.todo ? t("kpi.todoSub") : t("kpi.todoNone"), i: "upload" },
          { l: t("kpi.review"), v: c.review, s: t("kpi.reviewSub"), i: "clock" },
          { l: t("kpi.approved"), v: c.approved, s: t("kpi.approvedSub"), i: "check-circle" },
        ].map((k) => (
          <div className="card kpi" key={k.l}>
            <span className="ico-b">
              <Icon name={k.i} size={18} />
            </span>
            <div className="label">{k.l}</div>
            <div className="value">{f.num(k.v)}</div>
            <div className="sub">{k.s}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="toolbar">
          <Seg value={filter} onChange={setFilter} options={opts.map((o) => ({ ...o }))} label={t("filter")} />
          <div className="row" style={{ marginInlineStart: "auto" }}>
            <span className="small muted">{t("groupBy")}</span>
            <Seg value={by} onChange={setBy} label={t("groupBy")} options={[{ id: "request", label: t("byRequest") }, { id: "update", label: t("byUpdate") }]} />
          </div>
        </div>
      </div>
      {slotsQ.isLoading ? <LoadingBlock rows={3} /> : null}
      {slotsQ.isError ? <ErrorBlock onRetry={() => void slotsQ.refetch()} /> : null}
      {slotsQ.data && slots.length === 0 ? <EmptyBlock icon="upload" title={t("emptyTitle")} text={t("emptyText")} action={<Button href="/company/requests/new">{t("emptyAction")}</Button>} /> : null}
      {slotsQ.data && slots.length > 0 && groups.length === 0 ? <EmptyBlock icon="check-circle" title={t("nothingTitle")} text={t("nothingText")} /> : null}
      {groups.map((g) => {
        const upd = g.kind === "update" ? updates.data?.find((u) => u.id === g.id) : null;
        const first = g.slots[0];
        return (
          <section className="rdgroup" key={g.key} data-testid={`group-${g.key}`}>
            <header>
              {g.kind === "update" ? (
                <>
                  <Link href={`/company/updates?open=${g.id}`}>
                    <Icon name="globe" size={17} />
                    <b>{upd ? f.L(upd.title) : t("updateN", { id: String(g.id) })}</b>
                  </Link>
                  {upd ? <Chip tone="info" sm>{upd.authority.code}</Chip> : null}
                </>
              ) : g.kind === "request" ? (
                <>
                  <Link href={`/company/requests/${g.id}`}>
                    <Icon name="file" size={17} />
                    <b className="mono">{g.id}</b>
                  </Link>
                  {first?.subject.name ? <span className="muted small">{first.subject.name}</span> : null}
                </>
              ) : (
                <span>
                  <Icon name="file" size={17} />
                  <b>{t("notLinked")}</b>
                </span>
              )}
            </header>
            {g.slots.map((d) => (
              <SlotRow key={d.id} d={d} onUpload={setUp} reasonName={reasonName} />
            ))}
          </section>
        );
      })}
      <UploadDialog slot={up} onClose={() => setUp(null)} />
    </>
  );
}
