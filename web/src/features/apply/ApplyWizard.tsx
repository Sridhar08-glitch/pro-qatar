"use client";
import { useEffect, useReducer, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Stepper } from "@/components/ui/Stepper";
import { Skeleton } from "@/components/ui/Skeleton";
import { useService, useServiceMemory } from "@/hooks/useCatalogue";
import { requestsApi } from "@/lib/api";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { PaymentResult, Service } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import { DetailsStep } from "./DetailsStep";
import { DoneStep } from "./DoneStep";
import { DocumentsStep } from "./DocumentsStep";
import { PayStep } from "./PayStep";
import { ReviewStep } from "./ReviewStep";
import { ServicePicker } from "./ServicePicker";
import { initialWizard, stepIndex, STEPS, wizardReducer } from "./wizard";
import s from "./ApplyWizard.module.css";

/**
 * Reference vertical slice: an individual applies for a service.
 * Service (catalogue search) -> Details (form) -> Documents (required uploads) -> Review (fee breakdown with price status) -> Payment (enabled methods only) -> Confirmation.
 * Deep links: ?service=<slug> preselects a service (renewals), ?ref=<reference> resumes a request that still needs documents.
 */
export function ApplyWizard({ uploadTransport }: { uploadTransport?: UploadTransport }) {
  const t = useTranslations("apply");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const params = useSearchParams();
  const [state, dispatch] = useReducer(wizardReducer, initialWizard);
  const [payment, setPayment] = useState<PaymentResult | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const { markUsed } = useServiceMemory();
  const { service: chosen } = useService(state.serviceId);
  const preselect = params.get("service");
  const resume = params.get("ref");
  const resumed = useQuery({ queryKey: ["request", resume], queryFn: ({ signal }) => requestsApi.getRequest(resume as string, signal), enabled: !!resume && !state.request });
  const pre = useService(preselect);

  useEffect(() => {
    if (preselect && pre.service && state.step === "service" && !state.serviceId) dispatch({ type: "pickService", serviceId: pre.service.id });
  }, [preselect, pre.service, state.step, state.serviceId]);
  useEffect(() => {
    if (resumed.data && !state.request) dispatch({ type: "requestCreated", request: resumed.data });
  }, [resumed.data, state.request]);

  const labels: Record<(typeof STEPS)[number], string> = { service: t("steps.service"), details: t("steps.details"), documents: t("steps.documents"), review: t("steps.review"), pay: t("steps.pay"), done: t("steps.done") };
  const go = (step: (typeof STEPS)[number]) => dispatch({ type: "goto", step });
  const pick1 = (svc: Service) => {
    markUsed(svc.id);
    dispatch({ type: "pickService", serviceId: svc.id });
    window.scrollTo?.({ top: 0 });
  };

  let body: React.ReactNode;
  if (resume && resumed.isLoading) body = <Skeleton height={240} />;
  else if (state.step === "service") body = (
    <section className={s.panel} aria-labelledby="svc-h">
      <div>
        <h2 id="svc-h">{t("service.title")}</h2>
        <p className={s.lead}>{t("service.lead")}</p>
      </div>
      <ServicePicker audience="individual" onPick={pick1} />
    </section>
  );
  else if (state.step === "details" && chosen) body = <DetailsStep service={chosen} onBack={() => go("service")} onCreated={(r) => dispatch({ type: "requestCreated", request: r })} />;
  else if (state.step === "documents" && state.request) body = <DocumentsStep request={state.request} onChanged={(slot) => dispatch({ type: "slotUpdated", slot })} onBack={() => go("details")} onNext={() => go("review")} transport={uploadTransport} />;
  else if (state.step === "review" && state.request && chosen) body = <ReviewStep request={state.request} service={chosen} onBack={() => go("documents")} onNext={(n) => { setInvoiceNumber(n); go("pay"); }} onDone={() => go("done")} />;
  else if (state.step === "pay" && state.request && chosen && invoiceNumber) body = <PayStep request={state.request} service={chosen} invoiceNumber={invoiceNumber} onBack={() => go("review")} onPaid={(r) => { setPayment(r); go("done"); }} />;
  else if (state.step === "done" && state.request) body = <DoneStep request={state.request} payment={payment} onAnother={() => { dispatch({ type: "reset" }); setPayment(null); setInvoiceNumber(null); router.replace("/me/apply"); }} />;
  else body = <Skeleton height={240} />;

  return (
    <div className={s.page}>
      <div>
        <h1 style={{ fontSize: 28 }}>{t("title")}</h1>
        {chosen && state.step !== "service" ? <p className={s.lead}>{pick(chosen.name, locale)}</p> : null}
      </div>
      <div className={s.steps}>
        <Stepper label={t("stepsLabel")} current={stepIndex(state.step)} steps={STEPS.map((id) => ({ id, label: labels[id] }))} />
      </div>
      <div aria-live="polite">{body}</div>
    </div>
  );
}
