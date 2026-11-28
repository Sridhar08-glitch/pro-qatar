"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/forms/Input";
import { formatFileSize } from "@/lib/format";
import * as A from "./api";
import { DocStatus, PageHead, Panel, QueryBoundary, ReasonDialog, Seg, css as s, useCan, useLoc, useNotify } from "./kit";

/** View the uploaded file through a short-lived signed URL (never a public path). */
export function FileViewer({ fileId, name, open, onClose }: { fileId: number; name: string; open: boolean; onClose: () => void }) {
  const t = useTranslations("staff.docs");
  const q = useQuery({ queryKey: ["staff", "file-url", fileId], queryFn: () => A.fileUrl(fileId), enabled: open, staleTime: 240_000 });
  const isImg = /\.(png|jpe?g)$/i.test(name);
  return (
    <Dialog open={open} onClose={onClose} title={name} wide footer={<Button variant="ghost" onClick={onClose}>{t("close")}</Button>}>
      {q.isLoading ? <p className={s.muted}>{t("loadingFile")}</p> : null}
      {q.isError ? <EmptyState icon="alert" title={t("fileError")} text={t("fileErrorText")} /> : null}
      {q.data ? (
        <>
          {isImg ? <Image src={q.data.url} alt={name} width={800} height={600} unoptimized style={{ maxWidth: "100%", height: "auto", borderRadius: 10 }} /> : <iframe className={s.fileFrame} src={q.data.url} title={name} />}
          <p className={s.small}><a className={s.lnk} href={q.data.url} target="_blank" rel="noopener noreferrer">{t("openNew")}</a> <span className={s.muted}>{t("expires5")}</span></p>
        </>
      ) : null}
    </Dialog>
  );
}

/** Approve / reject with a bilingual reason / waive, with the file viewer. Used by the review queue and the request detail. */
export function DocActions({ slot, onDone }: { slot: A.DocSlot; onDone?: () => void }) {
  const t = useTranslations("staff.docs");
  const { bi } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canReview = useCan("review");
  const canWaive = useCan("waive");
  const [view, setView] = useState(false);
  const [reject, setReject] = useState(false);
  const [waive, setWaive] = useState(false);
  const [code, setCode] = useState("blur");
  const reasons = useQuery({ queryKey: ["rejection-reasons"], queryFn: A.rejectionReasons, staleTime: 3_600_000, enabled: reject });
  const done = () => { void qc.invalidateQueries({ queryKey: ["staff"] }); onDone?.(); };
  const approve = useMutation({ mutationFn: () => A.reviewDocument(slot.id, { decision: "approved" }), onSuccess: () => { ok(t("approved")); done(); }, onError: fail });
  const reviewable = ["uploaded", "under_review"].includes(slot.status) && !!slot.current_file;
  return (
    <span className={s.rowActions}>
      {slot.current_file ? <Button size="sm" variant="soft" icon="eye" onClick={() => setView(true)}>{t("view")}</Button> : null}
      {canReview && reviewable ? (
        <>
          <Button size="sm" icon="check" loading={approve.isPending} onClick={() => approve.mutate()}>{t("approve")}</Button>
          <Button size="sm" variant="danger" icon="x" onClick={() => setReject(true)}>{t("reject")}</Button>
        </>
      ) : null}
      {canWaive && !["approved", "waived"].includes(slot.status) ? <Button size="sm" variant="ghost" onClick={() => setWaive(true)}>{t("waive")}</Button> : null}
      {slot.current_file ? <FileViewer fileId={slot.current_file.id} name={slot.current_file.name} open={view} onClose={() => setView(false)} /> : null}
      <ReasonDialog open={reject} onClose={() => setReject(false)} title={t("rejectTitle", { name: bi(slot.name) })} description={t("rejectHelp")} label={t("rejectText")} confirmLabel={t("reject")} danger
        extra={<Select label={t("reasonCode")} value={code} onChange={(e) => setCode(e.target.value)} options={(reasons.data ?? [{ code: "blur", name: { en: "Image is blurred or cut off", ar: "الصورة غير واضحة أو مقصوصة" } }]).map((r) => ({ value: r.code, label: bi(r.name) }))} />}
        onConfirm={async (text) => { try { await A.reviewDocument(slot.id, { decision: "rejected", reason_code: code, reason_text: text }); ok(t("rejected")); done(); } catch (e) { fail(e); throw e; } }} />
      <ReasonDialog open={waive} onClose={() => setWaive(false)} title={t("waiveTitle", { name: bi(slot.name) })} description={t("waiveHelp")} label={t("waiveReason")} confirmLabel={t("waive")}
        onConfirm={async (text) => { try { await A.waiveDocument(slot.id, text); ok(t("waived")); done(); } catch (e) { fail(e); throw e; } }} />
    </span>
  );
}

export function DocumentsReview() {
  const t = useTranslations("staff.docs");
  const { bi, d } = useLoc();
  const [status, setStatus] = useState("uploaded");
  const [q, setQ] = useState("");
  const query = useQuery({ queryKey: ["staff", "review", status, q], queryFn: ({ signal }) => A.listReview({ status: status === "all" ? undefined : status, q: q.trim() || undefined }, signal), placeholderData: (p) => p });
  const rows = query.data?.results ?? [];
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} />
      <Panel flush>
        <div className={s.toolbar} style={{ paddingTop: 14 }}>
          <Seg label={t("filter")} value={status} onChange={setStatus} options={[["uploaded", t("toReview")], ["rejected", t("rejectedTab")], ["approved", t("approvedTab")], ["all", t("allTab")]]} />
          <div className={s.toolbarGrow}><Input label={t("search")} type="search" icon="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <QueryBoundary q={query} rows={4}>
          {rows.length === 0 ? (
            <EmptyState icon="check-circle" title={status === "uploaded" ? t("emptyTitle") : t("emptyOther")} text={status === "uploaded" ? t("emptyText") : undefined} />
          ) : (
            <div className={s.tableWrap} tabIndex={0}>
              <table className={s.tbl}>
                <caption className={s.sr}>{t("title")}</caption>
                <thead><tr><th scope="col">{t("document")}</th><th scope="col">{t("request")}</th><th scope="col">{t("subject")}</th><th scope="col">{t("file")}</th><th scope="col">{t("status")}</th><th scope="col">{t("due")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td><b>{bi(r.name)}</b>{r.required ? null : <span className={s.muted}> ({t("optional")})</span>}</td>
                      <td>{r.request ? <Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${r.request}`}>{r.request}</Link> : <span className={s.muted}>-</span>}</td>
                      <td>{r.subject?.name ?? r.owner ?? "-"}</td>
                      <td className={s.small}>{r.current_file ? `${r.current_file.name} (${formatFileSize(r.current_file.size)})` : "-"}</td>
                      <td><DocStatus status={r.status} /></td>
                      <td>{d(r.due_date)}</td>
                      <td><DocActions slot={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryBoundary>
      </Panel>
    </div>
  );
}
