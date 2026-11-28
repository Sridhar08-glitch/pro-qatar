"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { Input, RadioGroup } from "@/components/ui/forms/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { UploadDropzone } from "@/components/ui/UploadDropzone";
import { FeeBreakdown } from "@/components/domain/FeeBreakdown";
import { useBusinessProfile } from "@/hooks/useSystem";
import type { UploadEntry } from "@/hooks/useUpload";
import { requestsApi } from "@/lib/api";
import { fieldErrors, isApiError } from "@/lib/api/errors";
import type { PaymentResult, Service, ServiceRequest } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { pricingOf } from "@/lib/billing/pricing";
import { safeFileName, validateFile } from "@/lib/upload/validate";
import s from "./ApplyWizard.module.css";

type Method = "wallet" | "bank_transfer" | "fawran" | "card";

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Payment: only the methods the API lists (enabled by the owner) are offered: wallet, bank transfer with proof upload, Fawran, card via the
 * default provider. Every attempt carries an idempotency key, so a retry never charges twice.
 */
export function PayStep({ request, service, invoiceNumber, onPaid, onBack }: { request?: ServiceRequest; service?: Service; invoiceNumber: string; onPaid: (result: PaymentResult) => void; onBack: () => void }) {
  const t = useTranslations("apply.pay");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const profile = useBusinessProfile();
  const invoiceQ = useQuery({ queryKey: ["invoice", invoiceNumber], queryFn: ({ signal }) => requestsApi.getInvoice(invoiceNumber, signal) });
  const invoice = invoiceQ.data;
  const methods = useQuery({ queryKey: ["payment-methods", invoice?.total_minor], queryFn: ({ signal }) => requestsApi.getPaymentMethods(invoice?.total_minor, signal), enabled: !!invoice });
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: ({ signal }) => requestsApi.getWallet(signal), enabled: !!methods.data?.methods.includes("wallet") });
  const [method, setMethod] = useState<Method | "">("");
  const [bankRef, setBankRef] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [proofEntries, setProofEntries] = useState<UploadEntry[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const key = useRef(newKey());

  const pay = useMutation({
    mutationFn: () => {
      if (!invoice || !method) throw new Error("No method");
      return requestsApi.payInvoice(invoice.number, { method, reference: bankRef.trim() || undefined, proof: proof ?? undefined, idempotency_key: key.current });
    },
    onSuccess: (r) => onPaid(r),
    onError: (e) => {
      setErrors(fieldErrors(e));
      key.current = newKey();
      const code = isApiError(e) ? e.code : "";
      toast.error(t("failed"), code === "insufficient_balance" ? t("walletLowShort") : e instanceof Error ? e.message : undefined);
    },
  });

  // Bank proof: validated in the browser (type, size, content), sent together with the payment (contract: `proof` file on pay).
  const onProofFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const id = `proof-${Date.now()}`;
    const base = { id, name: safeFileName(f.name), size: f.size, progress: 1 };
    const v = await validateFile(f);
    if (v.ok) {
      setProof(f);
      setProofEntries([{ ...base, state: "accepted" }]);
    } else {
      setProof(null);
      setProofEntries([{ ...base, state: "rejected", reason: { code: v.code } }]);
    }
  };

  if (invoiceQ.isLoading || !invoice) return <Skeleton height={240} />;
  const enabled = new Set(methods.data?.methods ?? []);
  const bank = profile.data?.bank_details ?? null;
  const balance = wallet.data?.balance_minor ?? 0;
  const insufficient = invoice.total_minor > balance;
  const pricing = pricingOf(invoice, service);

  const options = [
    ...(enabled.has("wallet") ? [{ value: "wallet", label: t("wallet"), hint: insufficient ? t("walletLow", { balance: formatMoney(balance, locale) }) : t("walletBalance", { balance: formatMoney(balance, locale) }), disabled: insufficient }] : []),
    ...(enabled.has("bank_transfer") ? [{ value: "bank_transfer", label: t("bank"), hint: t("bankHint") }] : []),
    ...(enabled.has("card") && methods.data?.card_configured ? [{ value: "card", label: t("card"), hint: t("cardHint", { provider: methods.data.default_card_provider }) }] : []),
  ];

  const canPay = !!method && !pay.isPending && (method !== "bank_transfer" || (bankRef.trim().length > 2 && !!proof));
  return (
    <section className={s.panel} aria-labelledby="pay-h">
      <div>
        <h2 id="pay-h">{t("title")}</h2>
        <p className={s.lead}>{t("lead", { total: formatMoney(invoice.total_minor, locale) })}</p>
      </div>
      <FeeBreakdown lines={invoice.lines} govStatus={pricing.govStatus} />
      {methods.isLoading ? <p role="status">{t("loading")}</p> : null}
      {methods.isSuccess ? (
        <div className={s.method}>
          {options.length > 0 ? <RadioGroup legend={t("method")} name="method" value={method} onChange={(v) => setMethod(v as Method)} options={options} error={errors.method} /> : <EmptyState icon="wallet" title={t("noneTitle")} text={t("noneText")} />}
          {!methods.data.card_configured ? (
            <div className={`${s.banner} ${s.info}`} role="note">
              <Icon name="alert" size={20} />
              <span>{t("noCard")}</span>
            </div>
          ) : null}
          {method === "bank_transfer" ? (
            <div className={s.method}>
              {bank ? (
                <dl className={s.sum}>
                  <div className={s.sumRow}>
                    <dt>{t("bankName")}</dt>
                    <dd className="mono">{bank.bank}</dd>
                  </div>
                  <div className={s.sumRow}>
                    <dt>{t("accountName")}</dt>
                    <dd>{bank.account_name}</dd>
                  </div>
                  <div className={s.sumRow}>
                    <dt>IBAN</dt>
                    <dd className="mono bidi-ltr">{bank.iban}</dd>
                  </div>
                  <div className={s.sumRow}>
                    <dt>{t("transferReference")}</dt>
                    <dd className="mono">{invoice.number}</dd>
                  </div>
                  {bank.reference_rules ? <p className="small muted">{pick(bank.reference_rules, locale)}</p> : null}
                </dl>
              ) : (
                <div className={`${s.banner} ${s.warn}`} role="note">
                  <Icon name="alert" size={20} />
                  <span>{t("bankNotConfigured")}</span>
                </div>
              )}
              <Input label={t("bankRef")} required value={bankRef} onChange={(e) => setBankRef(e.target.value)} error={errors.reference} hint={t("bankRefHint")} />
              <UploadDropzone label={t("proof")} entries={proofEntries} onFiles={(f) => void onProofFiles(f)} onRemove={() => { setProof(null); setProofEntries([]); }} multiple={false} />
              {errors.proof ? <span role="alert" className="small" style={{ color: "var(--bad)" }}>{errors.proof}</span> : null}
              <p className="small muted">{t("bankPending")}</p>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className={s.actions}>
        <Button variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <div className={s.end}>
          <Button iconEnd="arrow" disabled={!canPay} loading={pay.isPending} onClick={() => pay.mutate()}>
            {method === "bank_transfer" ? t("submitTransfer") : t("payNow", { total: formatMoney(invoice.total_minor, locale) })}
          </Button>
        </div>
      </div>
      <span className="sr-only">{request?.ref}</span>
    </section>
  );
}
