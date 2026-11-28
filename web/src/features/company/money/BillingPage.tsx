"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { useBusinessProfile } from "@/hooks/useSystem";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { requestsApi } from "@/lib/api";
import { formatFileSize, majorToMinor } from "@/lib/format";
import { validateFile } from "@/lib/upload/validate";
import { useCan, useCompany } from "../CompanyProvider";
import { CDialog, Chip, EmptyBlock, ErrorBlock, LoadingBlock, PageHead, Panel, Seg, useFmt } from "../kit";
import { BarChart } from "./BarChart";
import { fetchBlob, getInvoiceDetail, getMethods, getMonthsReport, getWallet, listInvoices, listPayments, listTopups, listWalletTx, newKey, requestTopup, saveBlob, type InvoiceRow } from "./api";

type PayMethod = "wallet" | "bank_transfer" | "fawran" | "card";

export function BillingPage() {
  const t = useTranslations("company.money.billing");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const [topup, setTopup] = useState(false);
  const [payNo, setPayNo] = useState<string | null>(null);
  const [openNo, setOpenNo] = useState<string | null>(null);
  const [statusF, setStatusF] = useState<"all" | "unpaid" | "paid">("all");
  const wallet = useQuery({ queryKey: ["company", "wallet"], queryFn: ({ signal }) => getWallet(signal) });
  const tx = useQuery({ queryKey: ["company", "wallet-tx"], queryFn: ({ signal }) => listWalletTx(signal) });
  const topups = useQuery({ queryKey: ["company", "topups"], queryFn: ({ signal }) => listTopups(signal) });
  const inv = useQuery({ queryKey: ["company", "invoices"], queryFn: ({ signal }) => listInvoices(signal) });
  const pays = useQuery({ queryKey: ["company", "payments"], queryFn: ({ signal }) => listPayments(signal) });
  const months = useQuery({ queryKey: ["company", "report-months"], queryFn: ({ signal }) => getMonthsReport(signal) });
  const methods = useQuery({ queryKey: ["company", "methods"], queryFn: ({ signal }) => getMethods(undefined, signal) });

  const invoices = inv.data ?? [];
  const unpaid = invoices.filter((v) => v.status === "unpaid");
  const shown = invoices.filter((v) => statusF === "all" || v.status === statusF);
  const low = !!wallet.data?.low;
  const pending = (topups.data ?? []).filter((x) => x.status === "pending");
  const sumFee = invoices.reduce((n, v) => n + v.fee_minor, 0);
  const sumGov = invoices.reduce((n, v) => n + v.gov_fee_minor, 0);
  const mlist = months.data?.months ?? [];
  const mLabel = (ym: string) => f.date(`${ym}-01`, "monthYear").split(" ")[0] ?? ym;

  const csv = () => {
    const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
    const head = [t("invoice"), t("date"), t("ourFee"), t("govFee"), t("total"), t("status")].map(esc).join(",");
    const body = invoices.map((v) => [v.number, v.issued_on, v.fee_minor / 100, v.gov_fee_minor / 100, v.total_minor / 100, v.status].map(esc).join(","));
    saveBlob("invoices.csv", new Blob([`﻿${[head, ...body].join("\r\n")}`], { type: "text/csv" }));
    toast.success(t("csvDone"));
  };
  const statusChip = (s: string) => (s === "paid" ? <Chip tone="ok">{t("paid")}</Chip> : s === "unpaid" ? <Chip tone="warn">{t("unpaid")}</Chip> : <Chip tone="plain">{s}</Chip>);

  if (inv.isError && wallet.isError) return <ErrorBlock onRetry={() => { void inv.refetch(); void wallet.refetch(); }} />;
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")} />
      <div className="g12">
        <section className="card wallet s5 pad" style={{ padding: 22 }} aria-labelledby="h-wallet">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="eyebrow" id="h-wallet">{t("wallet")}</span>
            <Icon name="wallet" size={20} />
          </div>
          {wallet.isLoading ? <p className="muted">{t("loading")}</p> : null}
          {wallet.data ? (
            <>
              <div className="amt" data-testid="wallet-balance">{f.money(wallet.data.balance_minor)}</div>
              <p>{t("walletHelp", { amount: f.money(wallet.data.low_balance_minor) })}</p>
              {low ? (
                <div className="note warn" style={{ marginTop: 12, color: "var(--ink)" }}>
                  <span className="ico"><Icon name="alert" size={18} /></span>
                  <div>{t("lowBalance")}</div>
                </div>
              ) : null}
              {pending.length ? <p className="small" style={{ marginTop: 10 }} role="status">{t("pendingTopups", { count: pending.length, amount: f.money(pending.reduce((n, x) => n + x.amount_minor, 0)) })}</p> : null}
            </>
          ) : null}
          {can("wallet.topup") ? (
            <div className="row wrap" style={{ marginTop: 18 }}>
              <button type="button" className="btn gold" onClick={() => setTopup(true)}><Icon name="plus" size={16} />{t("topUp")}</button>
            </div>
          ) : null}
        </section>
        <section className="card s7" aria-labelledby="h-tx">
          <div className="card-h">
            <h2 id="h-tx">{t("activity")}</h2>
            {mlist.length ? <Chip tone="info" sm>{t("byMonth")}</Chip> : null}
          </div>
          <div className="card-b">
            {mlist.length ? <BarChart vals={mlist.map((x) => x.total_minor)} labels={mlist.map((x) => mLabel(x.month))} label={t("monthlySpend")} money /> : null}
            <div style={{ marginTop: 14 }}>
              {tx.isLoading ? <p className="muted">{t("loading")}</p> : null}
              {tx.data && tx.data.length === 0 ? <div className="empty"><p>{t("noActivity")}</p></div> : null}
              {(tx.data ?? []).slice(0, 5).map((x) => (
                <div className="nx" key={x.id}>
                  <span className={`ib ${x.kind === "credit" ? "ok" : ""}`}><Icon name={x.kind === "credit" ? "plus" : "receipt"} size={18} /></span>
                  <div className="t"><b>{x.invoice ? t("txInvoice", { number: x.invoice }) : x.kind === "credit" ? t("txTopup") : x.reason}</b><small>{f.date(x.at)}</small></div>
                  <b className="num" style={{ color: x.kind === "credit" ? "var(--ok)" : "inherit" }}><bdi dir="ltr">{x.kind === "credit" ? "+" : "−"}{f.money(x.amount_minor)}</bdi></b>
                </div>
              ))}
            </div>
          </div>
        </section>

        {unpaid.length && can("billing.pay") ? (
          <div className="s12">
            <div className="note warn">
              <span className="ico"><Icon name="alert" size={18} /></span>
              <div className="grow"><b>{t("unpaidCount", { count: unpaid.length })}</b>{unpaid[0]?.number} · {f.money(unpaid[0]?.total_minor ?? 0)}</div>
              <button type="button" className="btn primary sm" onClick={() => setPayNo(unpaid[0]?.number ?? null)}>{t("payNow")}</button>
            </div>
          </div>
        ) : null}

        <section className="card s12" aria-labelledby="h-inv">
          <div className="card-h">
            <h2 id="h-inv">{t("invoices")}</h2>
            <div className="row wrap" style={{ gap: 8 }}>
              <Seg value={statusF} onChange={setStatusF} label={t("filter")} options={[{ id: "all", label: t("all"), n: invoices.length }, { id: "unpaid", label: t("unpaid"), n: unpaid.length }, { id: "paid", label: t("paid"), n: invoices.length - unpaid.length }]} />
              <button type="button" className="btn ghost sm" onClick={csv} disabled={!invoices.length}><Icon name="download" size={16} />{t("exportCsv")}</button>
            </div>
          </div>
          {inv.isLoading ? <div className="card-b"><LoadingBlock rows={3} /></div> : null}
          {inv.data && invoices.length === 0 ? <EmptyBlock icon="receipt" title={t("emptyTitle")} text={t("emptyText")} action={<Button href="/company/requests/new" icon="plus">{t("newRequest")}</Button>} /> : null}
          {shown.length ? (
            <div className="table-wrap">
              <table className="table rt" data-testid="invoice-table">
                <caption className="sr-only">{t("invoices")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("invoice")}</th>
                    <th scope="col">{t("date")}</th>
                    <th scope="col" style={{ textAlign: "end" }}>{t("ourFee")}</th>
                    <th scope="col" style={{ textAlign: "end" }}>{t("govFeeAtCost")}</th>
                    <th scope="col" style={{ textAlign: "end" }}>{t("total")}</th>
                    <th scope="col">{t("status")}</th>
                    <th scope="col"><span className="sr-only">{t("actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((v: InvoiceRow) => (
                    <tr key={v.number} className="tr-click" data-testid={`invoice-${v.number}`}>
                      <td className="full">
                        <b className="mono"><button type="button" className="linkbtn rowlink" onClick={() => setOpenNo(v.number)}>{v.number}</button></b>
                        {v.request ? <><br /><span className="sub">{v.request}</span></> : null}
                      </td>
                      <td data-l={t("date")}>{f.date(v.issued_on)}</td>
                      <td data-l={t("ourFee")} className="num" style={{ textAlign: "end" }}>{f.money(v.fee_minor)}</td>
                      <td data-l={t("govFee")} className="num" style={{ textAlign: "end" }}>{f.money(v.gov_fee_minor)}</td>
                      <td data-l={t("total")} className="num" style={{ textAlign: "end" }}><b>{f.money(v.total_minor)}</b></td>
                      <td data-l={t("status")}>{statusChip(v.status)}</td>
                      <td className="full" style={{ textAlign: "end" }}>
                        {v.status === "unpaid" && can("billing.pay") ? <button type="button" className="btn primary sm" onClick={() => setPayNo(v.number)}>{t("pay")}</button> : <button type="button" className="btn ghost sm" onClick={() => setOpenNo(v.number)}>{t("view")}</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <Panel className="s6" title={t("methods")}>
          {methods.isLoading ? <p className="muted">{t("loading")}</p> : null}
          {methods.data ? (
            <>
              {methods.data.methods.map((m) => (
                <div className="pm" key={m}>
                  <span className="ico-b"><Icon name={m === "wallet" ? "wallet" : m === "card" ? "receipt" : "building"} size={18} /></span>
                  <div className="grow"><b>{t(`method.${m}`)}</b><br /><span className="small muted">{m === "wallet" && wallet.data ? f.money(wallet.data.balance_minor) : t(`methodHelp.${m}`)}</span></div>
                </div>
              ))}
              {!methods.data.card_configured ? <p className="small muted" style={{ marginTop: 8 }} data-testid="no-card">{t("noCard")}</p> : null}
              {methods.data.methods.length === 0 ? <p className="muted">{t("noMethods")}</p> : null}
            </>
          ) : null}
          <BankBox />
        </Panel>
        <Panel className="s6" title={t("twoLines")}>
          <p className="muted" style={{ marginBottom: 12 }}>{t("twoLinesText")}</p>
          <div className="fee">
            <div><span>{t("ourFee")}</span><span className="num">{f.money(sumFee)}</span></div>
            <div><span>{t("govPaidAtCost")}</span><span className="num">{f.money(sumGov)}</span></div>
          </div>
        </Panel>
        {pays.data && pays.data.length ? (
          <Panel className="s12" title={t("payments")}>
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">{t("payments")}</caption>
                <thead><tr><th scope="col">{t("invoice")}</th><th scope="col">{t("date")}</th><th scope="col">{t("methodCol")}</th><th scope="col" style={{ textAlign: "end" }}>{t("amount")}</th><th scope="col">{t("status")}</th></tr></thead>
                <tbody>
                  {pays.data.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.invoice}</td>
                      <td>{f.date(p.created_at)}</td>
                      <td>{t.has(`method.${p.method}`) ? t(`method.${p.method}` as never) : p.method}</td>
                      <td className="num" style={{ textAlign: "end" }}>{f.money(p.amount_minor)}</td>
                      <td><Chip tone={p.status === "succeeded" || p.status === "paid" ? "ok" : p.status === "pending" ? "warn" : p.status === "failed" ? "bad" : "plain"}>{t.has(`payStatus.${p.status}`) ? t(`payStatus.${p.status}` as never) : p.status}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}
        {(topups.data ?? []).length ? (
          <Panel className="s12" title={t("topupHistory")}>
            {(topups.data ?? []).map((x) => (
              <div className="nx" key={x.id}>
                <span className="ib"><Icon name="wallet" size={18} /></span>
                <div className="t"><b>{f.money(x.amount_minor)}</b><small>{f.date(x.created_at)}{x.reference_note ? ` · ${x.reference_note}` : ""}{x.reject_reason ? ` · ${x.reject_reason}` : ""}</small></div>
                <Chip tone={x.status === "confirmed" ? "ok" : x.status === "rejected" ? "bad" : "warn"}>{t.has(`topupStatus.${x.status}`) ? t(`topupStatus.${x.status}` as never) : x.status}</Chip>
              </div>
            ))}
          </Panel>
        ) : null}
      </div>
      {topup ? <TopupDialog onClose={() => setTopup(false)} /> : null}
      {payNo ? <PayDialog number={payNo} onClose={() => setPayNo(null)} /> : null}
      {openNo ? <InvoiceDialog number={openNo} onClose={() => setOpenNo(null)} onPay={(n) => { setOpenNo(null); setPayNo(n); }} /> : null}
    </>
  );
}

/** Bank details of the business (from the backend profile). Missing -> "not configured". */
function BankBox() {
  const t = useTranslations("company.money.billing");
  const f = useFmt();
  const p = useBusinessProfile();
  if (p.isLoading) return null;
  const b = p.data?.bank_details;
  if (!b) return <p className="small muted" style={{ marginTop: 10 }} data-testid="bank-missing">{t("bankMissing")}</p>;
  return (
    <div className="note" style={{ marginTop: 12 }} data-testid="bank-details">
      <span className="ico"><Icon name="building" size={18} /></span>
      <div>
        <b>{t("bankTitle")}</b>
        {b.bank} · {b.account_name}
        <br />
        <bdi dir="ltr" className="mono">{b.iban}</bdi>
        {b.reference_rules ? <><br /><span className="small muted">{f.L(b.reference_rules)}</span></> : null}
      </div>
    </div>
  );
}

function FileBox({ file, setFile, error, setError }: { file: File | null; setFile: (f: File | null) => void; error: string; setError: (s: string) => void }) {
  const t = useTranslations("company.money.billing");
  const tv = useTranslations("upload");
  const f = useFmt();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = async (l: FileList | File[] | null) => {
    const first = l && Array.from(l)[0];
    if (!first) return;
    const v = await validateFile(first);
    if (!v.ok) {
      setFile(null);
      setError(tv(`reason.${v.code}`));
      return;
    }
    setError("");
    setFile(first);
  };
  return (
    <>
      <div className="drop" role="button" tabIndex={0} style={over ? { borderColor: "var(--maroon-700)" } : undefined} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files); }}>
        <input ref={input} type="file" hidden data-testid="proof-file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => void pick(e.target.files)} />
        <Icon name="upload" size={22} />
        <b>{file ? `${file.name} (${formatFileSize(file.size, f.locale)})` : t("chooseProof")}</b>
        <small className="muted">{t("proofHint")}</small>
      </div>
      {error ? <small role="alert" style={{ color: "var(--bad)" }}>{error}</small> : null}
    </>
  );
}

function TopupDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("company.money.billing");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const methods = useQuery({ queryKey: ["company", "methods"], queryFn: ({ signal }) => getMethods(undefined, signal) });
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const key = useRef(newKey());
  const bankOk = methods.data ? methods.data.methods.includes("bank_transfer") || methods.data.methods.includes("fawran") : true;
  const save = useMutation({
    mutationFn: () => requestTopup({ amount_minor: majorToMinor(Number(amount)), idempotency_key: key.current, reference: ref.trim(), proof: file as File }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["company"] }); toast.success(t("topupSent")); onClose(); },
    onError: (e) => { setErrors(fieldErrors(e)); key.current = newKey(); toast.error(t("topupFailed"), e instanceof Error ? e.message : undefined); },
  });
  const submit = () => {
    const err: Record<string, string> = {};
    const n = Number(amount);
    if (!amount || !Number.isFinite(n) || n <= 0) err.amount_minor = t("amountRequired");
    if (!ref.trim()) err.reference = t("referenceRequired");
    if (!file) err.proof = t("proofRequired");
    setErrors(err);
    if (!Object.keys(err).length) save.mutate();
  };
  return (
    <CDialog open onClose={onClose} title={t("topUp")} footer={<><Button variant="ghost" onClick={onClose}>{t("cancel")}</Button><Button onClick={submit} loading={save.isPending} disabled={!bankOk}>{t("sendTopup")}</Button></>}>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {!bankOk ? <div className="note warn"><span className="ico"><Icon name="alert" size={18} /></span><div>{t("noBankTransfer")}</div></div> : <p className="small muted">{t("topupHow")}</p>}
        <BankBox />
        <div className="seg-f" style={{ justifySelf: "start" }}>
          {[1000, 2500, 5000, 10000].map((a) => (
            <button key={a} type="button" aria-pressed={amount === String(a)} onClick={() => setAmount(String(a))}>{f.qar(a)}</button>
          ))}
        </div>
        <label className="field">
          <span>{t("amountQar")}</span>
          <input className="input" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="2500" aria-invalid={!!errors.amount_minor} />
          {errors.amount_minor ? <small role="alert" style={{ color: "var(--bad)" }}>{errors.amount_minor}</small> : null}
        </label>
        <label className="field">
          <span>{t("transferRef")}</span>
          <input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} aria-invalid={!!errors.reference} />
          {errors.reference ? <small role="alert" style={{ color: "var(--bad)" }}>{errors.reference}</small> : null}
        </label>
        <FileBox file={file} setFile={setFile} error={fileErr || errors.proof || ""} setError={setFileErr} />
        <p className="small muted">{t("topupReview")}</p>
      </form>
    </CDialog>
  );
}

function PayDialog({ number, onClose }: { number: string; onClose: () => void }) {
  const t = useTranslations("company.money.billing");
  const f = useFmt();
  const qc = useQueryClient();
  const toast = useToast();
  const invQ = useQuery({ queryKey: ["company", "invoice", number], queryFn: ({ signal }) => getInvoiceDetail(number, signal) });
  const total = invQ.data?.total_minor;
  const methods = useQuery({ queryKey: ["company", "methods", total], queryFn: ({ signal }) => getMethods(total, signal), enabled: total !== undefined });
  const wallet = useQuery({ queryKey: ["company", "wallet"], queryFn: ({ signal }) => getWallet(signal) });
  const [method, setMethod] = useState<PayMethod | "">("");
  const [ref, setRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const key = useRef(newKey());
  const list = (methods.data?.methods ?? []) as PayMethod[];
  const enough = (wallet.data?.balance_minor ?? 0) >= (total ?? 0);
  const chosen: PayMethod | "" = method || (list.includes("wallet") && enough ? "wallet" : (list.find((m) => m !== "wallet") ?? ""));
  const pay = useMutation({
    mutationFn: () => requestsApi.payInvoice(number, { method: chosen as PayMethod, idempotency_key: key.current, reference: ref.trim() || undefined, proof: file ?? undefined }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["company"] });
      void qc.invalidateQueries({ queryKey: ["requests"] });
      if (chosen === "card" && r.payment.redirect_url) { window.location.assign(r.payment.redirect_url); return; }
      toast.success(chosen === "bank_transfer" || chosen === "fawran" ? t("payPending") : t("payDone"));
      onClose();
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      key.current = newKey();
      toast.error(isApiError(e) && e.code === "insufficient_balance" ? t("walletLow") : t("payFailed"), e instanceof Error ? e.message : undefined);
    },
  });
  const submit = () => {
    const err: Record<string, string> = {};
    if (!chosen) err.method = t("methodRequired");
    if (chosen === "bank_transfer" || chosen === "fawran") {
      if (!ref.trim()) err.reference = t("referenceRequired");
      if (!file) err.proof = t("proofRequired");
    }
    setErrors(err);
    if (!Object.keys(err).length) pay.mutate();
  };
  return (
    <CDialog open onClose={onClose} title={t("payInvoice", { number })} footer={<><Button variant="ghost" onClick={onClose}>{t("cancel")}</Button><Button onClick={submit} loading={pay.isPending} disabled={!total || !list.length}>{total ? t("payAmount", { amount: f.money(total) }) : t("pay")}</Button></>}>
      {invQ.isLoading || methods.isLoading ? <LoadingBlock rows={2} /> : null}
      {invQ.data ? (
        <div className="stack">
          <div className="fee"><div className="t"><span>{t("amountDue")}</span><span className="num">{f.money(invQ.data.total_minor)}</span></div></div>
          {list.length === 0 && methods.data ? <div className="note warn"><span className="ico"><Icon name="alert" size={18} /></span><div>{t("noMethods")}</div></div> : null}
          <div className="stack" role="radiogroup" aria-label={t("methods")}>
            {list.map((m) => {
              const disabled = m === "wallet" && !enough;
              return (
                <label className="payopt" key={m}>
                  <input type="radio" name="pm" value={m} checked={chosen === m} disabled={disabled} onChange={() => setMethod(m)} />
                  <div className="grow"><b>{t(`method.${m}`)}</b><small>{m === "wallet" ? `${f.money(wallet.data?.balance_minor ?? 0)}${enough ? "" : ` · ${t("notEnough")}`}` : t(`methodHelp.${m}`)}</small></div>
                </label>
              );
            })}
          </div>
          {methods.data && !methods.data.card_configured ? <p className="small muted">{t("noCard")}</p> : null}
          {errors.method ? <small role="alert" style={{ color: "var(--bad)" }}>{errors.method}</small> : null}
          {chosen === "bank_transfer" || chosen === "fawran" ? (
            <>
              <BankBox />
              <label className="field">
                <span>{t("transferRef")}</span>
                <input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} aria-invalid={!!errors.reference} />
                {errors.reference ? <small role="alert" style={{ color: "var(--bad)" }}>{errors.reference}</small> : null}
              </label>
              <FileBox file={file} setFile={setFile} error={fileErr || errors.proof || ""} setError={setFileErr} />
            </>
          ) : null}
        </div>
      ) : null}
    </CDialog>
  );
}

function InvoiceDialog({ number, onClose, onPay }: { number: string; onClose: () => void; onPay: (n: string) => void }) {
  const t = useTranslations("company.money.billing");
  const f = useFmt();
  const can = useCan();
  const toast = useToast();
  const { companyId } = useCompany();
  const q = useQuery({ queryKey: ["company", "invoice", number], queryFn: ({ signal }) => getInvoiceDetail(number, signal) });
  const v = q.data;
  const printable = async () => {
    try {
      const blob = await fetchBlob(`/invoices/${encodeURIComponent(number)}/html/`, { lang: f.ar ? "ar" : "en" }, companyId);
      const url = URL.createObjectURL(new Blob([blob], { type: "text/html" }));
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error(t("printFailed"));
    }
  };
  return (
    <CDialog open onClose={onClose} title={number} description={v ? f.date(v.issued_on) : undefined} footer={<><Button variant="ghost" onClick={onClose}>{t("close")}</Button>{v ? <Button variant="ghost" icon="download" onClick={() => void printable()}>{t("printable")}</Button> : null}{v?.status === "unpaid" && can("billing.pay") ? <Button onClick={() => onPay(number)}>{t("payNow")}</Button> : null}</>}>
      {q.isLoading ? <LoadingBlock rows={2} /> : null}
      {q.isError ? <ErrorBlock onRetry={() => void q.refetch()} /> : null}
      {v ? (
        <>
          <div className="fee" data-testid="invoice-lines">
            {v.lines.map((l) => (
              <div key={l.id}>
                <span>{f.L(l.description)}{l.kind === "gov_fee" ? <small>{t("atCost")}</small> : null}</span>
                <span className="num">{l.kind === "discount" ? "−" : ""}{f.money(Math.abs(l.amount_minor))}</span>
              </div>
            ))}
            <div className="t"><span>{t("total")}</span><span className="num">{f.money(v.total_minor)}</span></div>
          </div>
          <div className="row wrap" style={{ marginTop: 12, gap: 8 }}>{v.status === "paid" ? <Chip tone="ok">{t("paid")}</Chip> : <Chip tone="warn">{t("unpaid")}</Chip>}<span className="small muted">{t("due", { date: f.date(v.due_date) })}</span></div>
          {v.lines.some((l) => l.receipt_url) ? (
            <div className="stack" style={{ marginTop: 16 }}>
              <div className="sec-t">{t("receipts")}</div>
              {v.lines.filter((l) => l.receipt_url).map((l) => (
                <a key={l.id} className="dn-i" href={l.receipt_url ?? "#"} target="_blank" rel="noopener noreferrer">
                  <Icon name="receipt" size={18} />
                  <span className="grow" style={{ textAlign: "start" }}><b>{t("govReceipt")}</b><br /><small>{f.L(l.description)}</small></span>
                  <Icon name="download" size={16} />
                </a>
              ))}
            </div>
          ) : v.lines.some((l) => l.kind === "gov_fee") ? <p className="small muted" style={{ marginTop: 12 }}>{t("receiptAfter")}</p> : null}
          {v.payments.length ? (
            <div className="stack" style={{ marginTop: 16 }}>
              <div className="sec-t">{t("payments")}</div>
              {v.payments.map((p) => <div key={p.id} className="nx"><div className="t"><b>{t.has(`method.${p.method}`) ? t(`method.${p.method}` as never) : p.method}</b><small>{f.date((p as { created_at?: string }).created_at)}</small></div><Chip tone={p.status === "succeeded" || p.status === "paid" ? "ok" : p.status === "pending" ? "warn" : "bad"}>{t.has(`payStatus.${p.status}`) ? t(`payStatus.${p.status}` as never) : p.status}</Chip></div>)}
            </div>
          ) : null}
        </>
      ) : null}
    </CDialog>
  );
}
