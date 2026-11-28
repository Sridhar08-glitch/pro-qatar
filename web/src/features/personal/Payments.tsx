"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { UPLOAD_RULES } from "@/config/constants";
import { useBusinessProfile } from "@/hooks/useSystem";
import { requestsApi } from "@/lib/api";
import { buildUrl } from "@/lib/api/client";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import { tokenStore } from "@/lib/auth/token-store";
import { formatDate, formatMoney, majorToMinor } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { validateFile } from "@/lib/upload/validate";
import { PayStep } from "@/features/apply/PayStep";
import * as p from "./api";
import type { InvoiceRow } from "./api";
import { useCat, useRequestsList } from "./hooks";
import { Chip, EmptyBlock, ErrorBlock, Foot, GovTag, Ico, PageHead, Sheet, SkeletonView } from "./ui";

function newKey(prefix: string): string {
  return `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}

function TopupSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const tu = useTranslations("upload");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const qc = useQueryClient();
  const biz = useBusinessProfile();
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const key = useRef(newKey("topup"));
  const input = useRef<HTMLInputElement>(null);
  const bank = biz.data?.bank_details ?? null;
  const save = useMutation({
    mutationFn: () => p.createTopup({ amount_minor: majorToMinor(Number(amount)), idempotency_key: key.current, reference: ref.trim(), proof: proof ?? undefined }),
    onSuccess: () => {
      for (const k of ["topups", "wallet", "walletTx"]) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(t("pay.topupSent"));
      onClose();
    },
    onError: (e) => {
      key.current = newKey("topup");
      setErrs({ ...fieldErrors(e), _form: isApiError(e) ? e.message : t("common.failed") });
    },
  });
  const choose = async (f: File | null) => {
    if (!f) return;
    const v = await validateFile(f);
    if (!v.ok) {
      setProof(null);
      setErrs((x) => ({ ...x, proof: tu(`reason.${v.code}`) }));
      return;
    }
    setErrs((x) => ({ ...x, proof: "" }));
    setProof(f);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n: Record<string, string> = {};
    if (!(Number(amount) > 0)) n.amount_minor = t("pay.amountError");
    if (ref.trim().length < 3) n.reference = t("pay.refError");
    if (!proof) n.proof = t("pay.proofError");
    setErrs(n);
    if (Object.keys(n).length === 0) save.mutate();
  };
  return (
    <Sheet title={t("pay.topupTitle")} onClose={onClose}>
      {bank ? (
        <div className="paper">
          <div className="row"><span className="muted small grow">{t("pay.bank")}</span><b>{bank.bank}</b></div>
          <div className="row"><span className="muted small grow">{t("pay.accountName")}</span><b>{bank.account_name}</b></div>
          <div className="row"><span className="muted small grow">IBAN</span><b className="mono" dir="ltr">{bank.iban}</b></div>
          {bank.reference_rules ? <p className="small muted">{pick(bank.reference_rules, locale)}</p> : null}
        </div>
      ) : (
        <div className="banner" role="note"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{t("pay.bankNotConfigured")}</b></div></div>
      )}
      <form className="formgrid" onSubmit={submit} noValidate>
        <label className={`field ${errs.amount_minor ? "invalid" : ""}`}>
          <span>{t("pay.amount")}</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} dir="ltr" style={{ textAlign: "start" }} data-autofocus />
          {errs.amount_minor ? <span className="err" role="alert" style={{ display: "block" }}>{errs.amount_minor}</span> : null}
        </label>
        <label className={`field ${errs.reference ? "invalid" : ""}`}>
          <span>{t("pay.transferRef")}</span>
          <input className="input" value={ref} onChange={(e) => setRef(e.target.value)} dir="ltr" style={{ textAlign: "start" }} />
          {errs.reference ? <span className="err" role="alert" style={{ display: "block" }}>{errs.reference}</span> : null}
        </label>
        <div className={`upl ${proof ? "done" : ""}`} data-state={errs.proof ? "error" : undefined}>
          <div className="row">
            <div className="grow">
              <div className="t">{proof ? proof.name : t("pay.proof")}</div>
              <div className="s">{t("pay.proofHint")}</div>
            </div>
            <button type="button" className="btn sm soft" onClick={() => input.current?.click()}>
              <Icon name="upload" size={16} /> {proof ? t("common.replace") : t("common.choose")}
            </button>
          </div>
          <input ref={input} type="file" accept={UPLOAD_RULES.accept} hidden tabIndex={-1} aria-hidden="true" data-testid="topup-proof" onChange={(e) => void choose(e.target.files?.[0] ?? null)} />
          {errs.proof ? <span className="err" role="alert" style={{ display: "block" }}>{errs.proof}</span> : null}
        </div>
        {errs._form ? <div className="banner bad" role="alert"><span className="ic"><Icon name="alert" size={20} /></span><div className="grow"><b>{errs._form}</b></div></div> : null}
        <button className="btn primary lg block" type="submit" disabled={save.isPending || !bank}>
          {save.isPending ? t("common.saving") : t("pay.sendTopup")}
        </button>
        <p className="tiny muted">{t("pay.topupNote")}</p>
      </form>
    </Sheet>
  );
}

async function openPrintable(no: string, lang: string) {
  const token = tokenStore.get();
  const res = await fetch(buildUrl(p.invoiceHtmlUrl(no, lang)), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error("html");
  const blob = new Blob([await res.text()], { type: "text/html" });
  window.open(URL.createObjectURL(blob), "_blank", "noopener");
}

export function ReceiptSheet({ row, onClose }: { row: InvoiceRow; onClose: () => void }) {
  const t = useTranslations("personal");
  const ts = useTranslations("status.invoice");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const { cat } = useCat();
  const q = useQuery({ queryKey: ["invoice", row.number], queryFn: ({ signal }) => p.getInvoiceFull(row.number, signal) });
  const req = useQuery({ queryKey: ["request", row.request], queryFn: ({ signal }) => requestsApi.getRequest(row.request as string, signal), enabled: !!row.request });
  const svc = cat?.services.find((s) => s.id === req.data?.service?.id);
  const inv = q.data;
  return (
    <Sheet title={t("pay.receipt")} onClose={onClose}>
      {q.isLoading ? <p role="status">{t("common.loading")}</p> : null}
      {q.isError ? <p role="alert">{t("common.loadError")}</p> : null}
      {inv ? (
        <>
          <div className="paper receipt">
            <div className="row">
              <b className="grow">{inv.number}</b>
              <Chip tone={inv.status === "paid" ? "ok" : inv.status === "unpaid" ? "warn" : ""}>{ts(inv.status)}</Chip>
            </div>
            <div className="row"><span className="grow muted">{t("pay.date")}</span><span>{formatDate(inv.paid_at ?? inv.issued_on, locale)}</span></div>
            {req.data ? <div className="row"><span className="grow muted">{t("pay.request")}</span><span className="mono">{req.data.ref}</span></div> : null}
            <div className="divider" style={{ margin: "4px 0" }} />
            {inv.lines.map((l) => (
              <div className="row" key={l.id} style={l.kind === "discount" ? { color: "var(--ok)" } : undefined}>
                <span className="grow">
                  {pick(l.description, locale)} {l.kind === "gov_fee" && svc ? <GovTag status={svc.gov_fee.status} /> : null}
                  {l.kind === "gov_fee" && l.receipt_url ? <span className="tiny muted"> · {t("pay.govReceipt")}</span> : null}
                </span>
                <span>{l.kind === "discount" ? "- " : ""}{formatMoney(Math.abs(l.amount_minor), locale)}</span>
              </div>
            ))}
            <div className="divider" style={{ margin: "4px 0" }} />
            <div className="row"><b className="grow">{t("pay.total")}</b><b>{formatMoney(inv.total_minor, locale)}</b></div>
          </div>
          {inv.payments.length ? (
            <div className="small muted">
              {inv.payments.map((x) => (
                <div key={x.id}>{t("pay.paidBy", { method: t(`pay.method.${x.method}`), status: x.status })}</div>
              ))}
            </div>
          ) : null}
          <div className="actions">
            <button type="button" className="btn primary" onClick={() => void openPrintable(inv.number, locale).catch(() => toast.error(t("common.failed")))}>
              <Icon name="download" size={18} /> {t("pay.download")}
            </button>
            <button type="button" className="btn ghost" onClick={onClose}>{t("common.close")}</button>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}

export function PaySheet({ row, onClose }: { row: InvoiceRow; onClose: () => void }) {
  const t = useTranslations("personal");
  const toast = useToast();
  const qc = useQueryClient();
  const { cat } = useCat();
  const req = useQuery({ queryKey: ["request", row.request], queryFn: ({ signal }) => requestsApi.getRequest(row.request as string, signal), enabled: !!row.request });
  const svc = cat?.services.find((s) => s.id === req.data?.service?.id);
  return (
    <Sheet title={t("pay.payInvoice", { number: row.number })} onClose={onClose} size="wide">
      <PayStep
        request={req.data}
        service={svc}
        invoiceNumber={row.number}
        onBack={onClose}
        onPaid={(r) => {
          for (const k of ["invoices", "payments", "wallet", "walletTx", "requests", "request", "invoice"]) void qc.invalidateQueries({ queryKey: [k] });
          toast.success(r.invoice.status === "paid" ? t("pay.paidOk") : t("pay.pendingOk"));
          onClose();
        }}
      />
    </Sheet>
  );
}

/** Payments: wallet (balance, top-up by bank transfer with proof, movements), invoices to pay, receipts, and the payment methods the owner enabled. */
export function Payments() {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const requests = useRequestsList();
  const invoices = useQuery({ queryKey: ["invoices"], queryFn: ({ signal }) => p.listInvoices(signal) });
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: ({ signal }) => requestsApi.getWallet(signal) });
  const tx = useQuery({ queryKey: ["walletTx"], queryFn: ({ signal }) => p.listWalletTx(signal) });
  const topups = useQuery({ queryKey: ["topups"], queryFn: ({ signal }) => p.listTopups(signal) });
  const methods = useQuery({ queryKey: ["payment-methods", "all"], queryFn: ({ signal }) => requestsApi.getPaymentMethods(undefined, signal) });
  const [receipt, setReceipt] = useState<InvoiceRow | null>(null);
  const [pay, setPay] = useState<InvoiceRow | null>(null);
  const [topup, setTopup] = useState(false);
  const rows = invoices.data ?? [];
  const paid = rows.filter((r) => r.status === "paid");
  const unpaid = rows.filter((r) => r.status === "unpaid");
  const total = paid.reduce((n, r) => n + r.total_minor, 0);
  const gov = paid.reduce((n, r) => n + r.gov_fee_minor, 0);
  const enabled = methods.data?.methods ?? [];
  const canTopup = enabled.includes("bank_transfer") || enabled.includes("fawran");
  const titleOf = (r: InvoiceRow) => {
    const req = requests.data?.find((x) => x.ref === r.request);
    return req ? pick(req.service?.name ?? req.bundle?.name, locale) : r.number;
  };
  const whoOf = (r: InvoiceRow) => requests.data?.find((x) => x.ref === r.request)?.subjects[0]?.name ?? "";
  const pending = (topups.data ?? []).filter((x) => x.status === "pending");
  return (
    <>
      <PageHead title={t("pay.title")} lead={t("pay.lead")} />
      {invoices.isLoading ? <SkeletonView label={t("common.loading")} /> : null}
      {invoices.isError ? <ErrorBlock title={t("common.loadErrorTitle")} text={t("common.loadError")} onRetry={() => void invoices.refetch()} /> : null}
      {invoices.isSuccess ? (
        <div className="pay-sum">
          <div className="card"><div className="l">{t("pay.paidTotal")}</div><div className="v">{formatMoney(total, locale)}</div></div>
          <div className="card"><div className="l">{t("pay.govTotal")}</div><div className="v">{formatMoney(gov, locale)}</div></div>
        </div>
      ) : null}

      {unpaid.length ? (
        <>
          <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("pay.toPay")}</h2></div>
          <div className="card menu">
            {unpaid.map((r) => (
              <div className="rcpt" key={r.number}>
                <Ico name="receipt" tone="warn" />
                <div className="grow">
                  <div className="t">{titleOf(r)}</div>
                  <div className="s">{r.number} · {t("pay.dueOn", { date: formatDate(r.due_date, locale) })}</div>
                </div>
                <div style={{ textAlign: "end" }}>
                  <div className="amt">{formatMoney(r.total_minor, locale)}</div>
                  <button type="button" className="btn sm primary" onClick={() => setPay(r)} data-testid={`pay-${r.number}`}>{t("pay.payNow")}</button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("pay.receipts")}</h2></div>
      {invoices.isSuccess && paid.length === 0 ? <EmptyBlock icon="receipt" title={t("pay.emptyTitle")} text={t("pay.emptyText")} /> : null}
      {paid.length ? (
        <div className="card menu">
          {paid.map((r) => (
            <button type="button" className="rcpt" key={r.number} onClick={() => setReceipt(r)} data-testid={`receipt-${r.number}`}>
              <Ico name="receipt" tone="ok" />
              <div className="grow">
                <div className="t">{titleOf(r)}</div>
                <div className="s">{[whoOf(r), formatDate(r.paid_at ?? r.issued_on, locale)].filter(Boolean).join(" · ")}</div>
              </div>
              <div>
                <div className="amt">{formatMoney(r.total_minor, locale)}</div>
                <div className="tiny muted" style={{ textAlign: "end" }}>{t("pay.paid")}</div>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("pay.wallet")}</h2></div>
      <div className="card pad" data-testid="wallet-card">
        <div className="row">
          <Ico name="wallet" tone={wallet.data?.low ? "warn" : "ok"} />
          <div className="grow">
            <div className="small muted">{t("pay.balance")}</div>
            <div style={{ fontSize: 24, fontWeight: 750 }} className="num" data-testid="wallet-balance">{wallet.data ? formatMoney(wallet.data.balance_minor, locale) : "…"}</div>
          </div>
          {canTopup ? (
            <button type="button" className="btn primary" onClick={() => setTopup(true)} data-testid="topup-open">
              <Icon name="plus" size={18} /> {t("pay.topup")}
            </button>
          ) : null}
        </div>
        {wallet.data?.low ? <p className="small" style={{ color: "var(--warn)", marginTop: 8 }}>{t("pay.lowBalance")}</p> : null}
        {methods.isSuccess && !canTopup ? <p className="small muted" style={{ marginTop: 8 }}>{t("pay.topupOff")}</p> : null}
        {pending.length ? (
          <div className="small muted" style={{ marginTop: 8 }} role="status">
            {pending.map((x) => (
              <div key={x.id}>{t("pay.topupPending", { amount: formatMoney(x.amount_minor, locale) })}</div>
            ))}
          </div>
        ) : null}
        {(tx.data ?? []).length ? (
          <div style={{ marginTop: 10 }}>
            {(tx.data ?? []).slice(0, 6).map((x) => (
              <div className="docrow" key={x.id}>
                <Ico name={x.kind === "credit" ? "plus" : "receipt"} tone={x.kind === "credit" ? "ok" : ""} size={18} />
                <div className="grow">
                  <div className="t">{x.reason || (x.kind === "credit" ? t("pay.credit") : t("pay.debit"))}</div>
                  <div className="s">{formatDate(x.at, locale)}</div>
                </div>
                <b className="num" style={{ color: x.kind === "credit" ? "var(--ok)" : undefined }}>{x.kind === "credit" ? "+" : "-"} {formatMoney(x.amount_minor, locale)}</b>
              </div>
            ))}
          </div>
        ) : (
          <p className="small muted" style={{ marginTop: 8 }}>{t("pay.noMovements")}</p>
        )}
      </div>

      <div className="sec-h" style={{ marginTop: 24 }}><h2>{t("pay.methods")}</h2></div>
      <div className="card pad">
        {methods.isSuccess ? (
          <>
            <div className="tag-row">
              {enabled.map((m) => (
                <Chip key={m} tone="ok">{t(`pay.method.${m}`)}</Chip>
              ))}
            </div>
            {!methods.data?.card_configured ? <p className="small muted" style={{ marginTop: 8 }}>{t("pay.noCard")}</p> : null}
          </>
        ) : (
          <p className="small muted">{t("common.loading")}</p>
        )}
      </div>
      <Foot />
      {topup ? <TopupSheet onClose={() => setTopup(false)} /> : null}
      {receipt ? <ReceiptSheet row={receipt} onClose={() => setReceipt(null)} /> : null}
      {pay ? <PaySheet row={pay} onClose={() => setPay(null)} /> : null}
    </>
  );
}
