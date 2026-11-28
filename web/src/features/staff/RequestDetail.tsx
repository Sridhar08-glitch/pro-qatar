"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select, Textarea } from "@/components/ui/forms/Input";
import { Icon } from "@/components/ui/icons";
import { Tabs } from "@/components/ui/Tabs";
import { Tracker } from "@/components/ui/Stepper";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { DocActions } from "./DocReview";
import { SlaChip } from "./WorkQueue";
import { Bubble, Callout, DocStatus, PageHead, Panel, PriorityChip, QueryBoundary, ReasonDialog, ReqStatus, css as s, useCan, useLoc, useNotify } from "./kit";

const STATUSES = ["needs-docs", "in-progress", "waiting", "ready", "done", "on-hold"];

export function StaffRequestView({ reference }: { reference: string }) {
  const t = useTranslations("staff.req");
  const tc = useTranslations("staff.common");
  const ts = useTranslations("status.request");
  const { bi, d, n, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canAssign = useCan("assign");
  const canEscalate = useCan("escalate");
  const canBilling = useCan("billing");
  const canWork = useCan("work");
  const canReview = useCan("review");
  const q = useQuery({ queryKey: ["staff", "request", reference], queryFn: ({ signal }) => A.getRequest(reference, signal) });
  const team = useQuery({ queryKey: ["staff", "users-lite"], queryFn: () => A.listStaffUsers(), staleTime: 300_000, retry: false, enabled: canAssign });
  const docTypes = useQuery({ queryKey: ["doc-types"], queryFn: ({ signal }) => A.listDocumentTypes(signal), staleTime: 3_600_000 });
  const ledger = useQuery({ queryKey: ["staff", "ledger-req", reference], queryFn: ({ signal }) => A.getLedger({}, signal), enabled: canBilling, retry: false });
  const [tab, setTab] = useState("client");
  const [msg, setMsg] = useState("");
  const [minutes, setMinutes] = useState("");
  const [timerAt, setTimerAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { if (timerAt === null) return; const id = window.setInterval(() => tick((x) => x + 1), 15_000); return () => window.clearInterval(id); }, [timerAt]);
  const timerMin = timerAt === null ? 0 : Math.max(1, Math.ceil((Date.now() - timerAt) / 60_000));
  const [moveOpen, setMoveOpen] = useState(false);
  const [mv, setMv] = useState({ stage: "", status: "", client_note: "", note: "" });
  const [esc, setEsc] = useState(false);
  const [reqDoc, setReqDoc] = useState(false);
  const [rd, setRd] = useState({ document_type: "", note: "", due_date: "" });
  const [delOpen, setDelOpen] = useState(false);
  const [del, setDel] = useState({ status: "packed", courier_name: "", courier_phone: "", address: "", scheduled_for: "" });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff"] }); };

  const move = useMutation({
    mutationFn: () => A.transition(reference, { stage: mv.stage ? Number(mv.stage) : undefined, status: mv.status || undefined, note: mv.note || undefined, client_note: mv.client_note || undefined }),
    onSuccess: () => { ok(t("moved")); setMoveOpen(false); refresh(); },
    onError: fail,
  });
  const note = useMutation({
    mutationFn: () => A.addNote(reference, { body: msg.trim(), internal: tab === "internal", minutes: minutes ? Number(minutes) : undefined }),
    onSuccess: () => { ok(tab === "internal" ? t("noteAdded") : t("messageSent")); setMsg(""); setMinutes(""); refresh(); },
    onError: fail,
  });
  const approveAll = useMutation({
    mutationFn: async () => {
      const pending = (q.data?.documents ?? []).filter((x) => ["uploaded", "under_review"].includes(x.status) && !!x.current_file);
      for (const x of pending) await A.reviewDocument(x.id, { decision: "approved" });
      return pending.length;
    },
    onSuccess: (c) => { ok(t("approveAllOk", { n: c })); refresh(); },
    onError: fail,
  });
  const assignM = useMutation({ mutationFn: (officer: number | null) => A.assign(reference, officer), onSuccess: () => { ok(t("assigned")); refresh(); }, onError: fail });
  const prio = useMutation({ mutationFn: (p: string) => A.setPriority(reference, p), onSuccess: () => { ok(t("prioritySet")); refresh(); }, onError: fail });
  const reqDocM = useMutation({
    mutationFn: () => A.requestDocument(reference, { document_type: rd.document_type, note: rd.note || undefined, due_date: rd.due_date || undefined }),
    onSuccess: () => { ok(t("docRequested")); setReqDoc(false); setRd({ document_type: "", note: "", due_date: "" }); refresh(); },
    onError: fail,
  });
  const delM = useMutation({
    mutationFn: () => A.putDelivery(reference, { ...del, scheduled_for: del.scheduled_for || null }),
    onSuccess: () => { ok(t("deliverySaved")); setDelOpen(false); refresh(); },
    onError: fail,
  });

  const r = q.data;
  const title = r ? bi(r.bundle?.name ?? r.service?.name) : "";
  const stageLabel = (st: number) => (r ? bi(r.stages.find((x) => x.n === st)?.label) : "");
  const updateDocs = (r?.documents ?? []).filter((x) => x.update_id);
  const lines = useMemo(() => (ledger.data?.results ?? []).filter((l) => l.request === reference), [ledger.data, reference]);
  const preview = useMemo(() => {
    if (!r) return "";
    const st = mv.stage ? stageLabel(Number(mv.stage)) : stageLabel(r.stage);
    const body = t("previewBody", { client: r.owner.name, ref: r.ref, service: title, stage: st });
    return mv.client_note.trim() ? `${body}\n\n${mv.client_note.trim()}` : body;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, mv.stage, mv.client_note, locale]);

  if (q.isLoading || q.isError || !r) {
    return (
      <div className={s.page}>
        <QueryBoundary q={q} rows={6}>
          <EmptyState icon="file" title={t("notFound")} text={t("notFoundText")} action={<Button href="/staff/work-queue" variant="soft">{t("back")}</Button>} />
        </QueryBoundary>
      </div>
    );
  }
  const internal = r.internal_messages ?? r.messages.filter((m) => m.internal);
  const visible = r.messages.filter((m) => !m.internal);
  const thread = [...visible.map((m) => ({ ...m, internal: false })), ...internal.map((m) => ({ ...m, internal: true }))].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const openMove = () => { setMv({ stage: String(Math.min(6, r.stage + 1)), status: "", client_note: "", note: "" }); setMoveOpen(true); };

  return (
    <div className={s.page}>
      <PageHead crumbs={[{ label: t("queue"), href: "/staff/work-queue" }, { label: r.ref }]}
        title={<>{title} <span className={`${s.mono} ${s.muted}`} style={{ fontSize: 15 }}>{r.ref}</span></>}
        sub={<>{r.owner.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${r.owner.id}`}>{r.owner.name}</Link> : r.owner.name} · {t("opened", { date: d(r.opened_at) })}</>}
        actions={
          <>
            <ReqStatus status={r.status} /><PriorityChip priority={r.priority} /><SlaChip r={r} />
            {r.escalated ? <Badge tone="bad">{t("escalated")}</Badge> : null}
            {canWork ? <Button icon="arrow" onClick={openMove}>{t("moveStage")}</Button> : null}
          </>
        } />
      {r.approval.status === "pending" ? <Callout tone="warn">{t("approvalPending")}</Callout> : null}
      {r.stuck ? <Callout tone="warn" icon="clock">{t("stuckNote")}</Callout> : null}
      {updateDocs.length > 0 ? <Callout tone="info" icon="flag">{t("updateDocs", { n: updateDocs.length })}</Callout> : null}
      <Panel title={t("progress")} id="rq-prog"><Tracker stages={r.stages as never} stage={r.stage} done={r.status === "done"} /></Panel>

      <div className={s.split}>
        <div className={s.stack}>
          <Panel title={t("documents")} id="rq-docs" flush right={canWork ? <>{canReview && r.documents.some((x) => ["uploaded", "under_review"].includes(x.status) && !!x.current_file) ? <Button size="sm" variant="soft" icon="check" loading={approveAll.isPending} onClick={() => approveAll.mutate()}>{t("approveAll")}</Button> : null}<Button size="sm" variant="soft" icon="plus" onClick={() => setReqDoc(true)}>{t("requestDoc")}</Button></> : null}>
            {r.documents.length === 0 ? <div className={s.body}><p className={s.muted}>{t("noDocs")}</p></div> : (
              <ul className={s.list}>
                {r.documents.map((doc) => (
                  <li key={doc.id}>
                    <div className={s.grow}>
                      <b>{bi(doc.name)}</b> {doc.required ? null : <span className={s.muted}>({t("optional")})</span>}
                      <div className={`${s.small} ${s.muted}`}>
                        {doc.subject?.name ? `${doc.subject.name} · ` : ""}{doc.current_file ? doc.current_file.name : t("noFile")}{doc.due_date ? ` · ${t("due", { date: d(doc.due_date) })}` : ""}
                        {doc.rejection ? ` · ${doc.rejection.text || doc.rejection.reason}` : ""}{doc.waived_reason ? ` · ${doc.waived_reason}` : ""}
                      </div>
                    </div>
                    <DocStatus status={doc.status} />
                    <DocActions slot={doc} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("conversation")} id="rq-conv">
            <Tabs label={t("conversation")} value={tab} onChange={setTab} tabs={[{ id: "client", label: t("toClient") }, { id: "internal", label: t("internalNote") }]} />
            <div className={s.form} style={{ marginTop: 12 }}>
              {thread.length === 0 ? <p className={s.muted}>{t("noMessages")}</p> : (
                <ul className={s.tl}>
                  {thread.map((m) => (
                    <li key={`${m.internal}-${m.id}`}>
                      <span className={s.tli}><Icon name={m.internal ? "lock" : "chat"} size={14} /></span>
                      <div className={s.tlb}><b>{m.author}</b> {m.internal ? <Badge tone="gold" dot={false}>{t("internalTag")}</Badge> : null}<p style={{ margin: "2px 0" }}>{m.body}</p><small>{d(m.created_at)}</small></div>
                    </li>
                  ))}
                </ul>
              )}
              {canWork ? (
                <>
                  <Textarea label={tab === "internal" ? t("internalNote") : t("toClient")} hint={tab === "internal" ? t("internalHint") : t("clientHint")} value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} />
                  {(r.canned_replies ?? []).length > 0 ? (
                    <div className={`${s.row} ${s.wrap}`}>
                      <span className={s.muted}>{t("canned")}</span>
                      {r.canned_replies.map((c) => <Button key={c.key} size="sm" variant="ghost" onClick={() => setMsg(bi(c.body).replace("{name}", r.owner.name).replace("{ref}", r.ref))}>{bi(c.title)}</Button>)}
                    </div>
                  ) : null}
                  <div className={s.formActions}>
                    <Input label={t("minutes")} type="number" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} hint={t("timerHint")} optional />
                    {timerAt === null
                      ? <Button variant="ghost" icon="clock" onClick={() => setTimerAt(Date.now())}>{t("timerStart")}</Button>
                      : <Button variant="soft" icon="clock" onClick={() => { setMinutes(String(timerMin)); setTimerAt(null); }}>{t("timerStop", { m: timerMin })}</Button>}
                    <Button icon="chat" disabled={msg.trim().length < 2} loading={note.isPending} onClick={() => note.mutate()}>{tab === "internal" ? t("addNote") : t("sendMessage")}</Button>
                  </div>
                </>
              ) : null}
            </div>
          </Panel>

          <Panel title={t("timeline")} id="rq-tl">
            {r.history.length === 0 ? <p className={s.muted}>{t("noHistory")}</p> : (
              <ol className={s.tl}>
                {[...r.history].reverse().map((h, i) => (
                  <li key={i}>
                    <span className={s.tli}><Icon name={h.kind === "created" ? "plus" : h.to_stage ? "arrow" : "clock"} size={14} /></span>
                    <div className={s.tlb}>
                      <b>{h.kind === "created" ? t("hCreated") : h.to_stage ? t("hStage", { stage: stageLabel(h.to_stage) }) : h.to_status ? t("hStatus", { status: ts(h.to_status as "done") }) : h.kind}</b>
                      {h.note ? <div>{h.note}</div> : null}
                      <small>{d(h.at)} · {h.by ?? t("system")}</small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className={s.stack} aria-label={t("details")}>
          <Panel title={t("details")} id="rq-det">
            <dl className={s.dl}>
              <dt>{t("client")}</dt><dd>{r.owner.type === "company" ? <Link className={s.lnk} href={`/staff/companies/${r.owner.id}`}>{r.owner.name}</Link> : r.owner.name}</dd>
              <dt>{t("officer")}</dt>
              <dd>
                {canAssign ? (
                  <Select label={t("officer")} value={String(r.officer?.id ?? "")} onChange={(e) => assignM.mutate(e.target.value ? Number(e.target.value) : null)} placeholder={t("unassigned")}
                    options={(team.data ?? []).filter((u) => u.role !== "finance").map((u) => ({ value: String(u.id), label: bi(u.name) }))} />
                ) : (r.officer ? r.officer.name : t("unassigned"))}
              </dd>
              <dt>{t("priority")}</dt>
              <dd>{canWork ? <Select label={t("priority")} value={r.priority} onChange={(e) => prio.mutate(e.target.value)} options={["normal", "high", "urgent"].map((p) => ({ value: p, label: tc(`priority_${p}` as "priority_urgent") }))} /> : r.priority}</dd>
              <dt>{t("sla")}</dt><dd>{d(r.sla_due_date)} <SlaChip r={r} /></dd>
              <dt>{t("eta")}</dt><dd>{d(r.eta_date)}</dd>
              <dt>{t("version")}</dt><dd>{n(r.version)}</dd>
              <dt>{t("timeSpent")}</dt><dd>{t("min", { n: r.time_spent_minutes })}</dd>
              {r.note ? (<><dt>{t("clientNote")}</dt><dd>{r.note}</dd></>) : null}
            </dl>
            {canEscalate && !r.escalated ? <div style={{ marginTop: 12 }}><Button variant="soft" icon="flag" onClick={() => setEsc(true)}>{t("escalate")}</Button></div> : null}
          </Panel>

          {r.items?.length ? (
            <Panel title={t("bundleItems")} id="rq-items">
              <ul className={s.chk}>
                {r.items.map((it, i) => (<li key={i}><span className={`${s.chkI} ${it.status === "done" || (it.stage ?? 0) >= 6 ? s.ok : ""}`}><Icon name="check" size={13} /></span><span>{bi(it.name) || it.service}</span></li>))}
              </ul>
            </Panel>
          ) : null}

          <Panel title={t("fees")} id="rq-fees">
            <dl className={s.dl}>
              <dt>{t("ourFee")}</dt><dd className={s.num}>{formatMoney(r.fees.fee_minor, locale)}</dd>
              <dt>{t("govFee")}</dt><dd className={s.num}>{formatMoney(r.fees.gov_fee_minor, locale)} <span className={s.muted}>({t("atCost")})</span></dd>
              {r.fees.discount_minor ? (<><dt>{t("discount")}</dt><dd className={s.num}>-{formatMoney(r.fees.discount_minor, locale)}</dd></>) : null}
              <dt><b>{t("total")}</b></dt><dd className={s.num}><b>{formatMoney(r.fees.total_minor, locale)}</b></dd>
            </dl>
            {r.invoices.length ? (
              <ul className={s.list} style={{ marginTop: 10 }}>
                {r.invoices.map((i) => (<li key={i.number}><span className={`${s.mono} ${s.grow}`}>{i.number}</span><Badge tone={i.status === "paid" ? "ok" : i.status === "unpaid" ? "warn" : "neutral"}>{i.status}</Badge><span className={s.num}>{formatMoney(i.total_minor, locale)}</span></li>))}
              </ul>
            ) : <p className={s.muted}>{t("noInvoice")}</p>}
            {lines.length ? (
              <>
                <h3 style={{ fontSize: 13, margin: "12px 0 4px" }}>{t("ledgerLines")}</h3>
                <ul className={s.list}>{lines.map((l) => (<li key={l.id}><span className={s.grow}>{l.authority}</span><Badge tone={l.status === "held" ? "warn" : "ok"}>{l.status}</Badge><span className={s.num}>{formatMoney(l.amount_minor, locale)}</span></li>))}</ul>
              </>
            ) : null}
          </Panel>

          <Panel title={t("delivery")} id="rq-del" right={canWork ? <Button size="sm" variant="soft" onClick={() => { setDel({ status: r.delivery?.status ?? "packed", courier_name: r.delivery?.courier_name ?? "", courier_phone: r.delivery?.courier_phone ?? "", address: r.delivery?.address ?? "", scheduled_for: r.delivery?.scheduled_for?.slice(0, 16) ?? "" }); setDelOpen(true); }}>{t("editDelivery")}</Button> : null}>
            {r.delivery ? (
              <dl className={s.dl}>
                <dt>{t("deliveryStatus")}</dt><dd>{t(`del_${r.delivery.status}` as "del_packed")}</dd>
                <dt>{t("courier")}</dt><dd>{r.delivery.courier_name || "-"} {r.delivery.courier_phone ? <span className="bidi-ltr" dir="ltr">{r.delivery.courier_phone}</span> : null}</dd>
                <dt>{t("address")}</dt><dd>{r.delivery.address || "-"}</dd>
              </dl>
            ) : <p className={s.muted}>{t("noDelivery")}</p>}
          </Panel>
        </aside>
      </div>

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} title={t("moveStage")} description={t("moveHelp")} wide
        footer={<><Button variant="ghost" onClick={() => setMoveOpen(false)}>{tc("cancel")}</Button><Button loading={move.isPending} onClick={() => move.mutate()}>{t("confirmMove")}</Button></>}>
        <div className={s.form}>
          <div className={s.fgrid}>
            <Select label={t("stage")} value={mv.stage} onChange={(e) => setMv({ ...mv, stage: e.target.value })} options={[1, 2, 3, 4, 5, 6].map((x) => ({ value: String(x), label: `${n(x)}. ${stageLabel(x)}` }))} />
            <Select label={t("statusLabel")} value={mv.status} onChange={(e) => setMv({ ...mv, status: e.target.value })} placeholder={t("keepStatus")} options={STATUSES.map((x) => ({ value: x, label: ts(x as "done") }))} />
          </div>
          <Textarea label={t("clientNote")} hint={t("clientNoteHint")} value={mv.client_note} onChange={(e) => setMv({ ...mv, client_note: e.target.value })} rows={2} optional />
          <Textarea label={t("internalNote")} value={mv.note} onChange={(e) => setMv({ ...mv, note: e.target.value })} rows={2} optional />
          <div><b style={{ fontSize: 13 }}>{t("notifPreview")}</b><p className={`${s.small} ${s.muted}`}>{t("notifHelp")}</p><Bubble channel="whatsapp" text={preview} /></div>
        </div>
      </Dialog>
      <ReasonDialog open={esc} onClose={() => setEsc(false)} title={t("escalate")} description={t("escalateHelp")} label={t("escalateNote")} confirmLabel={t("escalate")}
        onConfirm={async (text) => { try { await A.escalate(reference, text); ok(t("escalated")); refresh(); } catch (e) { fail(e); throw e; } }} />
      <Dialog open={reqDoc} onClose={() => setReqDoc(false)} title={t("requestDoc")} description={t("requestDocHelp")}
        footer={<><Button variant="ghost" onClick={() => setReqDoc(false)}>{tc("cancel")}</Button><Button loading={reqDocM.isPending} disabled={!rd.document_type} onClick={() => reqDocM.mutate()}>{t("requestDoc")}</Button></>}>
        <div className={s.form}>
          <Select label={t("docType")} value={rd.document_type} onChange={(e) => setRd({ ...rd, document_type: e.target.value })} placeholder={tc("choose")} options={(docTypes.data ?? []).map((x) => ({ value: x.code, label: bi(x.name) }))} />
          <Input label={t("dueDate")} type="date" value={rd.due_date} onChange={(e) => setRd({ ...rd, due_date: e.target.value })} optional />
          <Textarea label={t("noteToClient")} value={rd.note} onChange={(e) => setRd({ ...rd, note: e.target.value })} rows={2} optional />
        </div>
      </Dialog>
      <Dialog open={delOpen} onClose={() => setDelOpen(false)} title={t("delivery")}
        footer={<><Button variant="ghost" onClick={() => setDelOpen(false)}>{tc("cancel")}</Button><Button loading={delM.isPending} onClick={() => delM.mutate()}>{tc("save")}</Button></>}>
        <div className={s.form}>
          <Select label={t("deliveryStatus")} value={del.status} onChange={(e) => setDel({ ...del, status: e.target.value })} options={["packed", "out", "delivered"].map((x) => ({ value: x, label: t(`del_${x}` as "del_packed") }))} />
          <div className={s.fgrid}>
            <Input label={t("courier")} value={del.courier_name} onChange={(e) => setDel({ ...del, courier_name: e.target.value })} optional />
            <Input label={t("courierPhone")} dir="ltr" value={del.courier_phone} onChange={(e) => setDel({ ...del, courier_phone: e.target.value })} optional />
          </div>
          <Input label={t("address")} value={del.address} onChange={(e) => setDel({ ...del, address: e.target.value })} optional />
          <Input label={t("scheduledFor")} type="datetime-local" value={del.scheduled_for} onChange={(e) => setDel({ ...del, scheduled_for: e.target.value })} optional />
          <p className={`${s.small} ${s.muted}`}>{t("notifyClient")}</p>
        </div>
      </Dialog>
    </div>
  );
}
