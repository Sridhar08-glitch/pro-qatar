"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Dialog } from "@/components/ui/Dialog";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/forms/Input";
import { Tabs } from "@/components/ui/Tabs";
import type { Tone } from "@/config/constants";
import { formatMoney } from "@/lib/format";
import * as A from "./api";
import { Callout, Kpi, PageHead, Panel, QueryBoundary, ReasonDialog, Seg, css as s, downloadCsv, useCan, useLoc, useNotify } from "./kit";

const LEDGER_TONE: Record<string, Tone> = { held: "warn", paid_out: "info", reconciled: "ok", refunded: "neutral", "no-receipt": "warn" };

export function FeeLedger() {
  const t = useTranslations("staff.ledger");
  const { locale } = useLoc();
  const canLedger = useCan("ledger");
  const [tab, setTab] = useState("ledger");
  const summary = useQuery({ queryKey: ["staff", "ledger-sum"], queryFn: ({ signal }) => A.getLedgerSummary(signal) });
  const sm = summary.data;
  return (
    <div className={s.page}>
      <PageHead title={t("title")} sub={t("sub")} />
      <div className={s.kpis}>
        <Kpi label={t("held")} value={sm ? formatMoney(sm.held_minor, locale) : "…"} tone="gold" sub={t("heldSub")} />
        <Kpi label={t("paidOut")} value={sm ? formatMoney(sm.paid_out_minor, locale) : "…"} sub={t("paidOutSub")} />
        <Kpi label={t("reconciled")} value={sm ? formatMoney(sm.reconciled_minor, locale) : "…"} tone="ok" />
        <Kpi label={t("noReceipt")} value={sm ? String(sm.no_receipt) : "…"} tone={sm?.no_receipt ? "warn" : "ok"} sub={t("noReceiptSub")} />
      </div>
      <Callout tone="info" icon="receipt">{t("atCost")}</Callout>
      <Tabs label={t("title")} value={tab} onChange={setTab} tabs={[{ id: "ledger", label: t("tLedger") }, { id: "topups", label: t("tTopups") }, { id: "payments", label: t("tPayments") }, { id: "invoices", label: t("tInvoices") }]} />
      {tab === "ledger" ? <LedgerTab canManage={canLedger} /> : null}
      {tab === "topups" ? <TopupsTab /> : null}
      {tab === "payments" ? <PaymentsTab /> : null}
      {tab === "invoices" ? <InvoicesTab /> : null}
    </div>
  );
}

function LedgerTab({ canManage }: { canManage: boolean }) {
  const t = useTranslations("staff.ledger");
  const tc = useTranslations("staff.common");
  const { d, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const [authority, setAuthority] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const q = useQuery({ queryKey: ["staff", "ledger", status, authority], queryFn: ({ signal }) => A.getLedger({ status: status || undefined, authority: authority || undefined }, signal) });
  const rows = q.data?.results ?? [];
  const authorities = [...new Set(rows.map((r) => r.authority).filter(Boolean))];
  const picked = rows.filter((r) => sel.has(r.id));
  const toggle = (id: number) => setSel((c) => { const x = new Set(c); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const reconSel = useMutation({
    mutationFn: async () => { const ready = picked.filter((r) => r.status === "paid_out" && r.receipt_url && r.difference_minor === 0); for (const r of ready) await A.reconcileLedger(r.id); return ready.length; },
    onSuccess: (c) => { ok(t("autoMatched", { n: c })); setSel(new Set()); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: fail,
  });
  const autoMatch = useMutation({
    mutationFn: async () => {
      const ready = rows.filter((r) => r.status === "paid_out" && r.receipt_url && r.difference_minor === 0);
      for (const r of ready) await A.reconcileLedger(r.id);
      return ready.length;
    },
    onSuccess: (c) => { ok(t("autoMatched", { n: c })); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: fail,
  });
  const chase = () => {
    const missing = rows.filter((r) => r.status === "held" || (r.status === "paid_out" && !r.receipt_url));
    const text = missing.map((r) => `${r.request ?? "-"} | ${r.authority} | ${formatMoney(r.amount_minor, locale)}`).join("\n");
    void navigator.clipboard?.writeText(`${t("chaseHeader")}\n${text}`);
    ok(t("chaseCopied", { n: missing.length }));
  };
  const [attach, setAttach] = useState<A.LedgerRow | null>(null);
  const rec = useMutation({ mutationFn: (id: number) => A.reconcileLedger(id), onSuccess: () => { ok(t("reconciledOk")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  return (
    <Panel flush title={t("tLedger")} id="lg-title" right={<><Button size="sm" variant="soft" icon="check" disabled={!canManage} loading={autoMatch.isPending} onClick={() => autoMatch.mutate()}>{t("autoMatch")}</Button><Button size="sm" variant="soft" icon="bell" disabled={rows.length === 0} onClick={chase}>{t("chase")}</Button><Button size="sm" variant="soft" icon="download" disabled={rows.length === 0} onClick={() => downloadCsv("fee-ledger.csv", [["id", "client", "request", "authority", "amount_qar", "paid_out_qar", "status", "invoice"], ...rows.map((r) => [r.id, r.client, r.request, r.authority, r.amount_minor / 100, r.paid_out_minor / 100, r.status, r.invoice])])}>{tc("exportCsv")}</Button></>}>
      <div className={s.toolbar}>
        <Seg label={t("status")} value={status || "all"} onChange={(v) => setStatus(v === "all" ? "" : v)} options={[["all", tc("all")], ["held", t("s_held")], ["paid_out", t("s_paid_out")], ["reconciled", t("s_reconciled")], ["refunded", t("s_refunded")]]} />
        <Select label={t("authority")} value={authority} onChange={(e) => setAuthority(e.target.value)} options={[{ value: "", label: tc("all") }, ...authorities.map((a) => ({ value: a, label: a }))]} />
      </div>
      <QueryBoundary q={q} rows={4}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="receipt" title={t("emptyTitle")} text={t("emptyText")} /></div> : (
          <div className={s.tableWrap} tabIndex={0}>
            <table className={s.tbl}>
              <caption className={s.sr}>{t("tLedger")}</caption>
              <thead><tr>{canManage ? <th scope="col" className={s.checkboxCol}><Checkbox label={<span className={s.sr}>{t("selectAll")}</span>} checked={sel.size === rows.length && rows.length > 0} onChange={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))} /></th> : null}<th scope="col">{t("client")}</th><th scope="col">{t("request")}</th><th scope="col">{t("authority")}</th><th scope="col">{t("invoice")}</th><th scope="col" className={s.end}>{t("amount")}</th><th scope="col" className={s.end}>{t("paidOutCol")}</th><th scope="col">{t("status")}</th><th scope="col"><span className={s.sr}>{t("actions")}</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={sel.has(r.id) ? s.sel : undefined}>
                    {canManage ? <td><Checkbox label={<span className={s.sr}>{`${r.client} ${r.request ?? ""}`}</span>} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td> : null}
                    <td>{r.client}</td>
                    <td>{r.request ? <Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${r.request}`}>{r.request}</Link> : "-"}</td>
                    <td><span className={s.tag}>{r.authority}</span></td><td className={s.mono}>{r.invoice ?? "-"}</td>
                    <td className={`${s.end} ${s.num}`}>{formatMoney(r.amount_minor, locale)}</td>
                    <td className={`${s.end} ${s.num}`}>{r.paid_out_minor ? formatMoney(r.paid_out_minor, locale) : "-"}{r.difference_minor ? <div className={`${s.small} ${s.stuck}`}>{t("diff", { amount: formatMoney(r.difference_minor, locale) })}</div> : null}</td>
                    <td><Badge tone={LEDGER_TONE[r.status] ?? "neutral"}>{t(`s_${r.status}` as "s_held")}</Badge>{r.paid_out_at ? <div className={`${s.small} ${s.muted}`}>{d(r.paid_out_at)}</div> : null}</td>
                    <td><span className={s.rowActions}>
                      {r.receipt_url ? <Button size="sm" variant="soft" icon="eye" href={r.receipt_url} target="_blank">{t("receipt")}</Button> : <Badge tone="warn" dot={false}>{t("noReceiptChip")}</Badge>}
                      {canManage && r.invoice && r.status !== "reconciled" && r.status !== "refunded" ? <Button size="sm" variant="soft" icon="upload" onClick={() => setAttach(r)}>{r.receipt_url ? t("replaceReceipt") : t("attachReceipt")}</Button> : null}
                      {canManage && r.status === "paid_out" ? <Button size="sm" icon="check" loading={rec.isPending && rec.variables === r.id} onClick={() => rec.mutate(r.id)}>{t("reconcile")}</Button> : null}
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryBoundary>
      <ReceiptDialog row={attach} onClose={() => setAttach(null)} />
      {sel.size > 0 ? (
        <div className={s.bulk} role="region" aria-label={t("bulkActions")}>
          <b>{t("selected", { n: sel.size })}</b>
          <Button size="sm" variant="soft" icon="check" loading={reconSel.isPending} onClick={() => reconSel.mutate()}>{t("reconcileSelected")}</Button>
          <Button size="sm" variant="soft" icon="download" onClick={() => downloadCsv("fee-ledger-selected.csv", [["id", "client", "request", "authority", "amount_qar", "paid_out_qar", "status", "invoice"], ...picked.map((r) => [r.id, r.client, r.request, r.authority, r.amount_minor / 100, r.paid_out_minor / 100, r.status, r.invoice])])}>{tc("exportCsv")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>{tc("clear")}</Button>
        </div>
      ) : null}
    </Panel>
  );
}

/** Attach the government receipt to the invoice line it paid. The ledger row has the invoice number; the line ids come from the invoice itself. */
function ReceiptDialog({ row, onClose }: { row: A.LedgerRow | null; onClose: () => void }) {
  const t = useTranslations("staff.ledger");
  const tc = useTranslations("common");
  const { bi, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const [lineId, setLineId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [paid, setPaid] = useState("");
  const inv = useQuery({ queryKey: ["staff", "invoice-lines", row?.invoice], queryFn: ({ signal }) => A.getInvoiceLines(row!.invoice!, signal), enabled: !!row?.invoice });
  const lines = (inv.data?.lines ?? []).filter((l) => l.kind === "gov_fee");
  useEffect(() => {
    if (!row) return;
    setFile(null); setPaid(String((row.paid_out_minor || row.amount_minor) / 100));
  }, [row]);
  useEffect(() => { if (lines.length && !lines.some((l) => String(l.id) === lineId)) setLineId(String(lines[0]!.id)); }, [lines, lineId]);
  const send = useMutation({
    mutationFn: () => A.uploadReceipt(Number(lineId), file!, Math.round(Number(paid) * 100)),
    onSuccess: () => { ok(t("receiptAttached")); void qc.invalidateQueries({ queryKey: ["staff"] }); onClose(); },
    onError: fail,
  });
  const valid = !!file && !!lineId && Number(paid) >= 0 && paid !== "";
  return (
    <Dialog open={!!row} onClose={onClose} title={t("attachReceipt")} description={row ? t("attachReceiptFor", { invoice: row.invoice ?? "" }) : undefined} dismissOnScrim={false}
      footer={<><Button variant="ghost" onClick={onClose}>{tc("close")}</Button><Button icon="upload" loading={send.isPending} disabled={!valid} onClick={() => send.mutate()}>{t("attachReceipt")}</Button></>}>
      <div className={s.form}>
        {inv.isLoading ? <p className={s.muted}>{tc("loading")}</p> : lines.length === 0 ? <Callout tone="warn" icon="receipt">{inv.isError ? t("receiptNoAccess") : t("receiptNoLines")}</Callout> : (
          <Select label={t("receiptLine")} value={lineId} onChange={(e) => setLineId(e.target.value)} options={lines.map((l) => ({ value: String(l.id), label: `${bi(l.description)} · ${formatMoney(l.amount_minor, locale)}` }))} />
        )}
        <Input label={t("receiptPaid")} type="number" min={0} step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} />
        <div><label className={s.small} htmlFor="rc-file"><b>{t("receiptFile")}</b></label><input id="rc-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      </div>
    </Dialog>
  );
}

function TopupsTab() {
  const t = useTranslations("staff.ledger");
  const { d, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canManage = useCan("billing");
  const [status, setStatus] = useState("pending");
  const [rej, setRej] = useState<A.TopUp | null>(null);
  const q = useQuery({ queryKey: ["staff", "topups", status], queryFn: ({ signal }) => A.listTopups({ status }, signal) });
  const rows = q.data?.results ?? [];
  const confirm = useMutation({ mutationFn: (id: number) => A.topupAction(id, "confirm"), onSuccess: () => { ok(t("topupConfirmed")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  const who = (r: A.TopUp) => (typeof r.owner === "string" ? r.owner : r.owner?.name) ?? r.client ?? "-";
  return (
    <Panel flush title={t("tTopups")} id="tp-title" right={<Seg label={t("status")} value={status} onChange={setStatus} options={[["pending", t("s_pending")], ["confirmed", t("s_confirmed")], ["rejected", t("s_rejected")]]} />}>
      <QueryBoundary q={q} rows={3}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="wallet" title={t("topupsEmpty")} text={t("topupsEmptyText")} /></div> : (
          <ul className={s.list} data-testid="topups">
            {rows.map((r) => (
              <li key={r.id}>
                <div className={s.grow}><b>{who(r)}</b><div className={`${s.small} ${s.muted}`}>{d(r.created_at)}{r.reference_note ? ` · ${r.reference_note}` : ""}{r.method ? ` · ${r.method}` : ""}</div></div>
                <b className={s.num}>{formatMoney(r.amount_minor, locale)}</b>
                <Badge tone={r.status === "confirmed" ? "ok" : r.status === "rejected" ? "bad" : "warn"}>{t(`s_${r.status}` as "s_pending")}</Badge>
                {r.proof_url ? <Button size="sm" variant="soft" icon="eye" href={r.proof_url} target="_blank">{t("proof")}</Button> : <span className={`${s.small} ${s.muted}`}>{t("noProof")}</span>}
                {canManage && r.status === "pending" ? (<>
                  <Button size="sm" icon="check" loading={confirm.isPending && confirm.variables === r.id} onClick={() => confirm.mutate(r.id)}>{t("confirmTopup")}</Button>
                  <Button size="sm" variant="danger" icon="x" onClick={() => setRej(r)}>{t("reject")}</Button>
                </>) : null}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      <ReasonDialog open={!!rej} onClose={() => setRej(null)} title={t("rejectTopup")} label={t("reason")} confirmLabel={t("reject")} danger
        onConfirm={async (text) => { try { await A.topupAction(rej!.id, "reject", text); ok(t("topupRejected")); void qc.invalidateQueries({ queryKey: ["staff"] }); } catch (e) { fail(e); throw e; } }} />
    </Panel>
  );
}

function PaymentsTab() {
  const t = useTranslations("staff.ledger");
  const tcm = useTranslations("common");
  const { d, locale } = useLoc();
  const { ok, fail } = useNotify();
  const qc = useQueryClient();
  const canManage = useCan("billing");
  const [rej, setRej] = useState<A.StaffPayment | null>(null);
  const [mode, setMode] = useState<"pending" | "refundable">("pending");
  const [refund, setRefund] = useState<A.StaffPayment | null>(null);
  const [rfAmount, setRfAmount] = useState("");
  const [rfReason, setRfReason] = useState("");
  const q = useQuery({ queryKey: ["staff", "payments", mode], queryFn: ({ signal }) => A.listPayments(mode === "refundable" ? { refundable: 1 } : { status: "pending" }, signal) });
  const canIntegrations = useCan("integrations");
  // Card refunds go through a card gateway: without an enabled provider there is nothing to refund and the dialog must say so (finance/admin can see the hub).
  const hub = useQuery({ queryKey: ["staff", "integrations", "gateway"], queryFn: () => A.listIntegrations(), enabled: mode === "refundable" && canIntegrations, retry: false, staleTime: 60_000 });
  const gateway = hub.data ? hub.data.some((i) => i.kind === "payment" && i.enabled && ["myfatoorah", "skipcash", "paytabs"].includes(i.provider)) : null;
  const openRefund = (p: A.StaffPayment) => { setRefund(p); setRfAmount(String((p.refundable_minor ?? p.amount_minor) / 100)); setRfReason(""); };
  const maxRefund = (refund?.refundable_minor ?? refund?.amount_minor ?? 0) / 100;
  const rfValid = Number(rfAmount) > 0 && Number(rfAmount) <= maxRefund && rfReason.trim().length >= 3;
  const doRefund = useMutation({
    mutationFn: () => A.paymentAction(refund!.id, "refund", { amount_minor: Math.round(Number(rfAmount) * 100), reason: rfReason.trim() }),
    onSuccess: () => { ok(t("refundDone")); setRefund(null); void qc.invalidateQueries({ queryKey: ["staff"] }); },
    onError: fail,
  });
  const rows = q.data?.results ?? [];
  const confirm = useMutation({ mutationFn: (id: number) => A.paymentAction(id, "confirm"), onSuccess: () => { ok(t("paymentConfirmed")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  const recon = useMutation({ mutationFn: () => A.reconcilePayments(), onSuccess: () => { ok(t("reconRun")); void qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: fail });
  return (
    <Panel flush title={t("tPayments")} id="pm-title" right={<><Seg label={t("tPayments")} value={mode} onChange={(v) => setMode(v as "pending" | "refundable")} options={[["pending", t("s_pending")], ["refundable", t("refundable")]]} />{canManage ? <Button size="sm" variant="soft" icon="refresh" loading={recon.isPending} onClick={() => recon.mutate()}>{t("reconcileCards")}</Button> : null}</>}>
      {mode === "refundable" && gateway === false ? <div className={s.body}><Callout tone="warn">{t("noGateway")}</Callout></div> : null}
      <QueryBoundary q={q} rows={3}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="check-circle" title={t("paymentsEmpty")} text={mode === "refundable" ? t("refundableEmpty") : t("paymentsEmptyText")} /></div> : (
          <ul className={s.list}>
            {rows.map((p) => (
              <li key={p.id}>
                <div className={s.grow}><b className={s.mono}>{p.invoice}</b> · {p.client}<div className={`${s.small} ${s.muted}`}>{t(`m_${p.method}` as "m_wallet")} · {d(p.created_at)}{p.reference_note ? ` · ${p.reference_note}` : ""}{mode === "refundable" && p.refunded_minor ? ` · ${t("refundedSoFar", { amount: formatMoney(p.refunded_minor, locale) })}` : ""}</div></div>
                <b className={s.num}>{formatMoney(p.amount_minor, locale)}</b>
                {p.proof_url ? <Button size="sm" variant="soft" icon="eye" href={p.proof_url} target="_blank">{t("proof")}</Button> : <span className={`${s.small} ${s.muted}`}>{t("noProof")}</span>}
                {canManage && mode === "pending" ? (<><Button size="sm" icon="check" loading={confirm.isPending && confirm.variables === p.id} onClick={() => confirm.mutate(p.id)}>{t("confirmPayment")}</Button><Button size="sm" variant="danger" icon="x" onClick={() => setRej(p)}>{t("reject")}</Button></>) : null}
                {canManage && mode === "refundable" && p.refundable !== false ? <Button size="sm" variant="danger" icon="refresh" onClick={() => openRefund(p)}>{t("refund")}</Button> : null}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      <Dialog open={!!refund} onClose={() => setRefund(null)} title={t("refundTitle")} description={refund ? t("refundFor", { invoice: refund.invoice ?? "", client: refund.client ?? "" }) : undefined} dismissOnScrim={false}
        footer={<><Button variant="ghost" onClick={() => setRefund(null)}>{tcm("close")}</Button><Button variant="danger" loading={doRefund.isPending} disabled={!rfValid} onClick={() => doRefund.mutate()}>{t("refund")}</Button></>}>
        <div className={s.form}>
          <Input label={t("refundAmount", { max: formatMoney(maxRefund * 100, locale) })} type="number" min={0.01} max={maxRefund} step="0.01" value={rfAmount} onChange={(e) => setRfAmount(e.target.value)} error={Number(rfAmount) > maxRefund ? t("refundTooMuch") : undefined} />
          <Textarea label={t("reason")} value={rfReason} onChange={(e) => setRfReason(e.target.value)} rows={3} required />
          <p className={`${s.small} ${s.muted}`}>{t("refundNote")}</p>
        </div>
      </Dialog>
      <ReasonDialog open={!!rej} onClose={() => setRej(null)} title={t("rejectPayment")} label={t("reason")} confirmLabel={t("reject")} danger
        onConfirm={async (text) => { try { await A.paymentAction(rej!.id, "reject", { reason: text }); ok(t("paymentRejected")); void qc.invalidateQueries({ queryKey: ["staff"] }); } catch (e) { fail(e); throw e; } }} />
    </Panel>
  );
}

function InvoicesTab() {
  const t = useTranslations("staff.ledger");
  const tc = useTranslations("staff.common");
  const { d, locale } = useLoc();
  const [status, setStatus] = useState("");
  const q = useQuery({ queryKey: ["staff", "invoices", status], queryFn: ({ signal }) => A.listInvoices({ status: status || undefined }, signal) });
  const rows = q.data?.results ?? [];
  return (
    <Panel flush title={t("tInvoices")} id="iv-title">
      <div className={s.toolbar}><Seg label={t("status")} value={status || "all"} onChange={(v) => setStatus(v === "all" ? "" : v)} options={[["all", tc("all")], ["unpaid", t("s_unpaid")], ["paid", t("s_paid")], ["void", t("s_void")]]} /></div>
      <QueryBoundary q={q} rows={3}>
        {rows.length === 0 ? <div className={s.body}><EmptyState icon="receipt" title={t("invoicesEmpty")} /></div> : (
          <div className={s.tableWrap} tabIndex={0}><table className={s.tbl}><caption className={s.sr}>{t("tInvoices")}</caption>
            <thead><tr><th scope="col">{t("invoice")}</th><th scope="col">{t("client")}</th><th scope="col">{t("request")}</th><th scope="col">{t("issued")}</th><th scope="col">{t("status")}</th><th scope="col" className={s.end}>{t("fee")}</th><th scope="col" className={s.end}>{t("gov")}</th><th scope="col" className={s.end}>{t("total")}</th></tr></thead>
            <tbody>{rows.map((i) => (<tr key={i.number}><td className={s.mono}>{i.number}</td><td>{i.owner.name}</td><td>{i.request ? <Link className={`${s.lnk} ${s.mono}`} href={`/staff/requests/${i.request}`}>{i.request}</Link> : "-"}</td><td>{d(i.issued_on)}</td><td><Badge tone={i.status === "paid" ? "ok" : i.status === "unpaid" ? "warn" : "neutral"}>{t(`s_${i.status}` as "s_paid")}</Badge></td><td className={`${s.end} ${s.num}`}>{formatMoney(i.fee_minor, locale)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(i.gov_fee_minor, locale)}</td><td className={`${s.end} ${s.num}`}>{formatMoney(i.total_minor, locale)}</td></tr>))}</tbody></table></div>
        )}
      </QueryBoundary>
    </Panel>
  );
}
