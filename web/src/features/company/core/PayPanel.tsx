"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useBusinessProfile } from "@/hooks/useSystem";
import { requestsApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import type { Invoice, PaymentResult } from "@/lib/api/types";
import { validateFile } from "@/lib/upload/validate";
import { ErrorBlock, LoadingBlock, useFmt } from "../kit";
import { getInvoice } from "./api";

type Method = "wallet" | "bank_transfer" | "fawran" | "card";
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`);

/**
 * Pay one invoice. Only the methods GET /integrations/payment-methods/ lists are offered (wallet, bank transfer with proof, Fawran,
 * card through a configured provider). Every attempt carries an idempotency key so a retry never charges twice.
 */
export function PayPanel({ invoiceNumber, onPaid, onCancel, hideTotal }: { invoiceNumber: string; onPaid: (r: PaymentResult) => void; onCancel?: () => void; hideTotal?: boolean }) {
  const t = useTranslations("company.core.pay");
  const tu = useTranslations("upload.reason");
  const f = useFmt();
  const profile = useBusinessProfile();
  const inv = useQuery({ queryKey: ["company", "invoice", invoiceNumber], queryFn: ({ signal }) => getInvoice(invoiceNumber, signal) });
  const invoice: Invoice | undefined = inv.data;
  const methods = useQuery({ queryKey: ["company", "pay-methods", invoice?.total_minor], queryFn: ({ signal }) => requestsApi.getPaymentMethods(invoice?.total_minor, signal), enabled: !!invoice });
  const wallet = useQuery({ queryKey: ["company", "wallet"], queryFn: ({ signal }) => requestsApi.getWallet(signal), enabled: !!methods.data?.methods.includes("wallet") });
  const [method, setMethod] = useState<Method | "">("");
  const [ref, setRef] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [proofErr, setProofErr] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiErr, setApiErr] = useState("");
  const key = useRef(newKey());

  const pay = useMutation({
    mutationFn: () => {
      if (!invoice || !method) throw new Error("method");
      return requestsApi.payInvoice(invoice.number, { method, reference: ref.trim() || undefined, proof: proof ?? undefined, idempotency_key: key.current });
    },
    onSuccess: (r) => {
      if (r.payment.redirect_url) window.location.assign(r.payment.redirect_url);
      else onPaid(r);
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      setApiErr(isApiError(e) ? (e.code === "insufficient_balance" ? t("walletLow") : e.message) : t("failed"));
      key.current = newKey();
    },
  });

  if (inv.isLoading) return <LoadingBlock rows={2} />;
  if (inv.isError || !invoice) return <ErrorBlock onRetry={() => void inv.refetch()} />;
  const enabled = new Set(methods.data?.methods ?? []);
  const bank = profile.data?.bank_details ?? null;
  const balance = wallet.data?.balance_minor ?? 0;
  const short = invoice.total_minor > balance;
  const opt = (id: Method, title: string, sub: string, disabled?: boolean) => (
    <label className="payopt" key={id}>
      <input type="radio" name="pay" value={id} checked={method === id} disabled={disabled} onChange={() => { setMethod(id); setApiErr(""); setErrors({}); }} />
      <div className="grow">
        <b>{title}</b>
        <small>{sub}</small>
      </div>
    </label>
  );
  const needsProof = method === "bank_transfer" || method === "fawran";
  const can = !!method && !pay.isPending && (!needsProof || (ref.trim().length > 2 && !!proof));
  const onProof = async (file: File | undefined) => {
    setProofErr("");
    setProof(null);
    if (!file) return;
    const v = await validateFile(file);
    if (v.ok) setProof(file);
    else setProofErr(tu(v.code));
  };
  return (
    <div className="stack">
      {hideTotal ? null : (
        <p>
          {t("lead", { number: invoice.number })} <b className="num">{f.money(invoice.total_minor)}</b>
        </p>
      )}
      {methods.isLoading ? <p role="status">{t("loading")}</p> : null}
      {methods.isSuccess && enabled.size === 0 ? (
        <div className="note warn">
          <Icon name="alert" size={18} />
          <div>
            <b>{t("noneTitle")}</b>
            {t("noneText")}
          </div>
        </div>
      ) : null}
      {methods.isSuccess ? (
        <div className="stack" role="radiogroup" aria-label={t("method")}>
          {enabled.has("wallet") ? opt("wallet", t("wallet"), short ? t("walletShort", { balance: f.money(balance) }) : t("walletBalance", { balance: f.money(balance), after: f.money(balance - invoice.total_minor) }), short) : null}
          {enabled.has("bank_transfer") ? opt("bank_transfer", t("bank"), t("bankHint")) : null}
          {enabled.has("fawran") ? opt("fawran", t("fawran"), t("fawranHint")) : null}
          {enabled.has("card") && methods.data?.card_configured ? opt("card", t("card"), t("cardHint", { provider: methods.data.default_card_provider })) : null}
          {!methods.data?.card_configured ? (
            <div className="note">
              <Icon name="alert" size={18} />
              <div>{t("noCard")}</div>
            </div>
          ) : null}
        </div>
      ) : null}
      {method === "wallet" && short ? (
        <div className="note warn">
          <Icon name="wallet" size={18} />
          <div>
            {t("walletLow")} <Link href="/company/billing">{t("topUp")}</Link>
          </div>
        </div>
      ) : null}
      {needsProof ? (
        <div className="stack">
          {bank ? (
            <div className="note">
              <Icon name="building" size={18} />
              <div>
                <b>{t("transferDetails")}</b>
                <span>{bank.bank} · {bank.account_name}</span>
                <br />
                <span dir="ltr" className="mono">{bank.iban}</span>
                <br />
                {t("useReference", { number: invoice.number })}
                {bank.reference_rules ? <><br />{f.L(bank.reference_rules)}</> : null}
              </div>
            </div>
          ) : (
            <div className="note warn" role="alert">
              <Icon name="alert" size={18} />
              <div>{t("bankNotConfigured")}</div>
            </div>
          )}
          <label className="field">
            <span>{t("reference")}</span>
            <input className={`input${errors.reference ? " invalid" : ""}`} value={ref} onChange={(e) => setRef(e.target.value)} autoComplete="off" dir="ltr" />
            {errors.reference ? <span role="alert" className="small" style={{ color: "var(--bad)" }}>{errors.reference}</span> : null}
          </label>
          <label className="field">
            <span>{t("proof")}</span>
            <input className="input" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => void onProof(e.target.files?.[0])} />
            {proof ? <span className="small muted">{proof.name}</span> : null}
            {proofErr || errors.proof ? <span role="alert" className="small" style={{ color: "var(--bad)" }}>{proofErr || errors.proof}</span> : null}
          </label>
          <p className="small muted">{t("bankPending")}</p>
        </div>
      ) : null}
      {apiErr ? (
        <div className="note bad" role="alert">
          <Icon name="alert" size={18} />
          <div>{apiErr}</div>
        </div>
      ) : null}
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        {onCancel ? <button type="button" className="btn ghost" onClick={onCancel}>{t("cancel")}</button> : null}
        <button type="button" className="btn primary" disabled={!can} onClick={() => pay.mutate()}>
          {pay.isPending ? t("working") : needsProof ? t("submitTransfer") : t("payNow", { total: f.money(invoice.total_minor) })}
        </button>
      </div>
    </div>
  );
}
