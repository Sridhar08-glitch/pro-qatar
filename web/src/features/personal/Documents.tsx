"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { UPLOAD_RULES } from "@/config/constants";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { validateFile } from "@/lib/upload/validate";
import * as p from "./api";
import type { RadarItem, VaultDocument } from "./api";
import { DocSheet, renewalInProgress, useDaysText } from "./DocParts";
import { useCat, useFamily, useIndividual, useRadar, useRequestsList, useVault } from "./hooks";
import { ReadinessTrend, ReminderControls, RemindNowButton } from "./Reminders";
import { AuthorisationCard } from "./Signatures";
import { Banner, Chip, DaysBadge, EmptyBlock, ErrorBlock, Foot, IdCard, PageHead, Seg, SkeletonView, urgOf } from "./ui";
import { Sheet } from "./ui";

function downloadIcs(docs: VaultDocument[]) {
  const rows = docs
    .filter((d) => d.expiry_date)
    .map((d) => {
      const ds = (d.expiry_date as string).replace(/-/g, "");
      return `BEGIN:VEVENT\r\nUID:doc-${d.id}@proqatar\r\nDTSTAMP:${ds}T080000Z\r\nDTSTART;VALUE=DATE:${ds}\r\nSUMMARY:${d.name.en} (${d.owner}) expires\r\nEND:VEVENT`;
    })
    .join("\r\n");
  const blob = new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ProQatar//EN\r\n${rows}\r\nEND:VCALENDAR`], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "my-expiry-dates.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Add a document to the vault (type, owner, number, expiry, file). Validated here by content, again by the server. */
function AddDocumentSheet({ onClose, replace }: { onClose: () => void; replace?: VaultDocument }) {
  const t = useTranslations("personal");
  const tu = useTranslations("upload");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const { cat } = useCat();
  const family = useFamily();
  const [type, setType] = useState(replace?.document_type ?? "");
  const [owner, setOwner] = useState<string>(replace?.family_member_id ? String(replace.family_member_id) : "me");
  const [number, setNumber] = useState(replace?.number ?? "");
  const [expiry, setExpiry] = useState(replace?.expiry_date ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const types = (cat?.document_types ?? []).filter((d) => d.has_expiry || true);
  const save = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("file");
      return p.uploadVaultDocument({ document_type: type, file, family_member_id: owner === "me" ? null : Number(owner), number: number || undefined, expiry_date: expiry || undefined });
    },
    onSuccess: () => {
      for (const k of ["vault", "radar", "family"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(t("docs.added"));
      onClose();
    },
    onError: (e) => setErr({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") }),
  });
  const choose = async (f: File | null) => {
    if (!f) return;
    const v = await validateFile(f);
    if (!v.ok) {
      setFile(null);
      setErr({ file: tu(`reason.${v.code}`) });
      return;
    }
    setErr({});
    setFile(f);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!type) next.type = t("docs.chooseType");
    if (!file) next.file = t("docs.chooseFile");
    setErr(next);
    if (Object.keys(next).length === 0) save.mutate();
  };
  return (
    <Sheet title={replace ? t("docs.uploadCopy") : t("docs.addTitle")} onClose={onClose}>
      <form className="formgrid" onSubmit={submit} noValidate>
        <label className={`field ${err.type ? "invalid" : ""}`}>
          <span>{t("docs.type")}</span>
          <select className="input" value={type} onChange={(e) => setType(e.target.value)} disabled={!!replace} aria-invalid={!!err.type}>
            <option value="">{t("docs.chooseType")}</option>
            {types.map((d) => (
              <option key={d.code} value={d.code}>
                {pick(d.name, locale)}
              </option>
            ))}
          </select>
          {err.type ? <span className="err" role="alert" style={{ display: "block" }}>{err.type}</span> : null}
        </label>
        {!replace ? (
          <label className="field">
            <span>{t("docs.owner")}</span>
            <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="me">{t("docs.me")}</option>
              {(family.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {pick(m.name, locale)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>{t("docs.number")}</span>
          <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} dir="ltr" style={{ textAlign: "start" }} autoComplete="off" />
        </label>
        <label className="field">
          <span>{t("docs.expiryDate")}</span>
          <input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </label>
        <div className={`upl ${file ? "done" : ""}`} data-state={err.file ? "error" : undefined}>
          <div className="row">
            <div className="grow">
              <div className="t">{file ? file.name : t("docs.file")}</div>
              <div className="s">{t("docs.fileHint")}</div>
            </div>
            <button type="button" className="btn sm soft" onClick={() => input.current?.click()}>
              <Icon name="upload" size={16} /> {file ? t("common.replace") : t("common.choose")}
            </button>
          </div>
          <input ref={input} type="file" accept={UPLOAD_RULES.accept} capture={undefined} hidden tabIndex={-1} aria-hidden="true" data-testid="vault-file-input" onChange={(e) => void choose(e.target.files?.[0] ?? null)} />
          {err.file ? <span className="err" role="alert" style={{ display: "block" }}>{err.file}</span> : null}
        </div>
        {err._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{err._form}</b></div></div> : null}
        <button type="submit" className="btn primary lg block" disabled={save.isPending}>
          {save.isPending ? t("common.saving") : replace ? t("docs.uploadCopy") : t("docs.add")}
        </button>
      </form>
    </Sheet>
  );
}

function VaultCard({ d, radar, activeRef, onRenew, onAdd }: { d: VaultDocument; radar?: RadarItem; activeRef?: string; onRenew: (i: RadarItem) => void; onAdd: (d: VaultDocument) => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const daysText = useDaysText();
  const dl = d.days_left;
  const u = dl !== null ? urgOf(dl) : null;
  const view = async () => {
    try {
      const r = await p.documentDownloadUrl(d.id);
      window.open(r.url, "_blank", "noopener");
    } catch {
      toast.error(t("common.failed"));
    }
  };
  return (
    <article className={`card dcard ${u?.c ?? ""}`} aria-label={pick(d.name, locale)} data-testid={`vault-${d.id}`}>
      <div className="head">
        <IdCard type={d.document_type} />
        <div className="grow">
          <div className="t">{pick(d.name, locale)}</div>
          <div className="s">
            {d.family_member_id ? `${d.owner} · ` : ""}
            {d.number ? <span className="mono" dir="ltr">{d.number}</span> : null}
          </div>
        </div>
        {dl !== null ? <DaysBadge days={dl} /> : null}
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {u && dl !== null ? <Chip tone={u.k}>{dl < 0 ? t("days.expired") : u.k === "bad" ? t("docs.urgent") : u.k === "warn" ? t("docs.soon") : u.k === "info" ? t("docs.planAhead") : t("docs.allGood")}</Chip> : <Chip plain>{t("docs.noExpiry")}</Chip>}
        {d.expiry_date && dl !== null ? <span className="small muted">{daysText(dl)} · {t("docs.expiresOn", { date: formatDate(d.expiry_date, locale) })}</span> : null}
        {d.review_status !== "approved" ? <Chip tone={d.review_status === "rejected" ? "bad" : "info"} plain>{t(`docs.review.${d.review_status === "approved" || d.review_status === "rejected" ? d.review_status : "pending"}`)}</Chip> : null}
      </div>
      {dl !== null ? <ReminderControls
          target={{ kind: "document", id: d.id, familyId: d.family_member_id }}
          extra={
            <>
              <RemindNowButton documentId={d.id} />
              {d.current_file ? <button type="button" className="linkish" onClick={() => void view()}>{t("docs.viewFile")}</button> : null}
            </>
          }
        /> : null}
      <div className="actions">
        {activeRef ? (
          <Link className="btn soft" href={`/me/applications/${activeRef}`}>
            <Icon name="clock" size={18} /> {t("docs.trackRenewal")}
          </Link>
        ) : radar?.renewable && radar.renewal_service ? (
          <button type="button" className="btn primary" onClick={() => onRenew(radar)}>
            <Icon name="refresh" size={18} /> {t("docs.renewNow")}
          </button>
        ) : dl !== null ? (
          <Link className="btn primary" href="/me/messages">
            <Icon name="chat" size={18} /> {t("docs.askRenew")}
          </Link>
        ) : null}
        <button type="button" className="btn ghost" onClick={() => onAdd(d)}>
          <Icon name="upload" size={18} /> {t("docs.uploadCopy")}
        </button>
        {dl === null && d.current_file ? (
          <button type="button" className="btn ghost" onClick={() => void view()}>
            <Icon name="eye" size={18} /> {t("docs.viewFile")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

/** Documents vault: every document of me and my family with its expiry, reminders, renewal and upload of a new copy. */
export function Documents() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const vault = useVault();
  const radar = useRadar();
  const requests = useRequestsList();
  const ind = useIndividual();
  const [f, setF] = useState<"me" | "family" | "all">("me");
  const [sheet, setSheet] = useState<null | { replace?: VaultDocument }>(null);
  const [open, setOpen] = useState<RadarItem | null>(null);
  const myName = ind.data ? pick(ind.data.name, locale) : "";
  const docs = (vault.data ?? [])
    .filter((d) => (f === "all" ? true : f === "me" ? d.family_member_id === null : d.family_member_id !== null))
    .sort((a, b) => (a.days_left ?? 99999) - (b.days_left ?? 99999));
  const soon = docs.filter((d) => d.days_left !== null && d.days_left <= 30).length;
  const radarOf = (d: VaultDocument) => (radar.data ?? []).find((r) => r.document_id === d.id);
  const activeRef = (d: VaultDocument) => {
    const r = radarOf(d);
    return r && renewalInProgress(r, requests.data, myName) ? (requests.data ?? []).find((x) => x.stage < 6 && x.service?.id === r.renewal_service && (x.subjects[0]?.name ?? myName) === r.owner)?.ref : undefined;
  };
  return (
    <>
      <PageHead title={t("docs.title")} lead={t("docs.lead")} />
      <Seg value={f} onChange={setF} label={t("radar.whose")} options={[{ value: "me", label: t("docs.mine") }, { value: "family", label: t("radar.who.family") }, { value: "all", label: t("radar.who.all") }]} />
      {vault.isSuccess ? (
        <div style={{ margin: "16px 0" }}>
          <Banner
            tone={soon ? "" : "ok"}
            icon={soon ? "alert" : "check-circle"}
            title={soon ? t("docs.soonBanner", { count: soon }) : t("docs.nothingSoon")}
            text={t("docs.alertsAt")}
            action={
              <button type="button" className="btn sm ghost" onClick={() => downloadIcs(vault.data ?? [])} disabled={!(vault.data ?? []).some((d) => d.expiry_date)}>
                <Icon name="calendar" size={16} /> {t("docs.addToCalendar")}
              </button>
            }
          />
        </div>
      ) : null}
      <AuthorisationCard />
      {vault.isLoading ? <SkeletonView label={t("common.loading")} /> : null}
      {vault.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void vault.refetch()} /> : null}
      {vault.isSuccess && docs.length === 0 ? (
        <EmptyBlock icon="id" title={t("docs.emptyTitle")} text={t("docs.emptyText")} action={<button type="button" className="btn primary" onClick={() => setSheet({})}>{t("docs.add")}</button>} />
      ) : null}
      {docs.map((d) => (
        <VaultCard key={d.id} d={d} radar={radarOf(d)} activeRef={activeRef(d)} onRenew={setOpen} onAdd={(x) => setSheet({ replace: x })} />
      ))}
      {vault.isSuccess && docs.length > 0 ? (
        <button type="button" className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setSheet({})}>
          <Icon name="plus" size={18} /> {t("docs.add")}
        </button>
      ) : null}
      <div style={{ marginTop: 16 }}><ReadinessTrend /></div>
      <Foot />
      {sheet ? <AddDocumentSheet onClose={() => setSheet(null)} replace={sheet.replace} /> : null}
      {open ? <DocSheet item={open} active={false} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
