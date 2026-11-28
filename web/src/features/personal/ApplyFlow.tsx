"use client";
import { useEffect, useMemo, useReducer, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/Skeleton";
import { DocumentsStep } from "@/features/apply/DocumentsStep";
import { DoneStep } from "@/features/apply/DoneStep";
import { PayStep } from "@/features/apply/PayStep";
import { ReviewStep } from "@/features/apply/ReviewStep";
import { initialWizard, wizardReducer, type StepId } from "@/features/apply/wizard";
import { useService, useServiceMemory } from "@/hooks/useCatalogue";
import { requestsApi } from "@/lib/api";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { Bundle, PaymentResult, PriceStatus, Service } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { ApplyDetails } from "./ApplyDetails";
import { useCat } from "./hooks";
import { ServiceBrowse } from "./ServiceBrowse";
import { AuthorisationBanner } from "./Signatures";

const ORDER = ["service", "details", "documents", "review", "pay"] as const;

function worst(statuses: PriceStatus[]): PriceStatus {
  return statuses.includes("to_confirm") ? "to_confirm" : statuses.includes("indicative") ? "indicative" : "verified";
}

/**
 * The individual's apply flow: Service -> Details -> Documents -> Review -> Pay -> Done, with the demo's step header.
 * Deep links: ?service=<id> (renewals), ?for=<family id>, ?pack=<bundle id>, ?ref=<reference> (resume a request that still needs documents).
 * The steps are the same tested components the rest of the product uses; the request is created on the Details step.
 */
export function ApplyFlow({ uploadTransport }: { uploadTransport?: UploadTransport }) {
  const t = useTranslations("personal");
  const ta = useTranslations("apply");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const params = useSearchParams();
  const { cat } = useCat();
  const [state, dispatch] = useReducer(wizardReducer, initialWizard);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [forFamily, setForFamily] = useState<string | null>(params.get("for"));
  const [payment, setPayment] = useState<PaymentResult | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const { markUsed } = useServiceMemory();
  const { service: chosenService } = useService(state.serviceId);
  const preselect = params.get("service");
  const packParam = params.get("pack");
  const resume = params.get("ref");
  const pre = useService(preselect);
  const resumed = useQuery({ queryKey: ["request", resume], queryFn: ({ signal }) => requestsApi.getRequest(resume as string, signal), enabled: !!resume && !state.request });

  useEffect(() => {
    if (preselect && pre.service && state.step === "service" && !state.serviceId && !state.request) dispatch({ type: "pickService", serviceId: pre.service.id });
  }, [preselect, pre.service, state.step, state.serviceId, state.request]);
  useEffect(() => {
    if (packParam && cat && !bundle && state.step === "service") {
      const b = cat.bundles.find((x) => x.id === packParam);
      if (b && b.items[0]) {
        setBundle(b);
        dispatch({ type: "pickService", serviceId: b.items[0] });
      }
    }
  }, [packParam, cat, bundle, state.step]);
  useEffect(() => {
    if (resumed.data && !state.request) {
      dispatch({ type: "requestCreated", request: resumed.data });
      if (resumed.data.bundle && cat) setBundle(cat.bundles.find((b) => b.id === resumed.data?.bundle?.id) ?? null);
    }
  }, [resumed.data, state.request, cat]);

  // A pack is priced like its worst item (an unverified government fee anywhere makes the total an estimate).
  const packService: Service | undefined = useMemo(() => {
    if (!bundle || !cat) return undefined;
    const items = bundle.items.map((id) => cat.services.find((s) => s.id === id)).filter((s): s is Service => !!s);
    const first = items[0];
    return first ? { ...first, gov_fee: { ...first.gov_fee, status: worst(items.map((s) => s.gov_fee.status)) } } : undefined;
  }, [bundle, cat]);
  const chosen = bundle ? packService : chosenService;
  const title = bundle ? pick(bundle.name, locale) : chosen ? pick(chosen.name, locale) : "";
  const stepNo = state.step === "done" ? 5 : ORDER.indexOf(state.step as (typeof ORDER)[number]) + 1;
  const go = (step: StepId) => dispatch({ type: "goto", step });
  const labels: Record<(typeof ORDER)[number], string> = { service: ta("steps.service"), details: ta("steps.details"), documents: ta("steps.documents"), review: ta("steps.review"), pay: ta("steps.pay") };
  const pickService = (s: Service, fam?: number | null) => {
    markUsed(s.id);
    setBundle(null);
    if (fam) setForFamily(String(fam));
    dispatch({ type: "pickService", serviceId: s.id });
    window.scrollTo?.({ top: 0 });
  };
  const pickPack = (b: Bundle) => {
    setBundle(b);
    if (b.items[0]) dispatch({ type: "pickService", serviceId: b.items[0] });
    window.scrollTo?.({ top: 0 });
  };
  const reset = () => {
    dispatch({ type: "reset" });
    setBundle(null);
    setPayment(null);
    setInvoiceNumber(null);
    router.replace("/me/apply");
  };

  let body: React.ReactNode;
  if (resume && resumed.isLoading) body = <Skeleton height={240} />;
  else if (state.step === "service") body = <ServiceBrowse onPick={pickService} onPickPack={pickPack} initialQuery={params.get("q") ?? ""} />;
  else if (state.step === "details" && chosen)
    body = <ApplyDetails title={title} serviceIds={bundle ? bundle.items : [chosen.id]} bundleId={bundle?.id ?? null} service={chosen} defaultFor={forFamily} onCreated={(r) => dispatch({ type: "requestCreated", request: r })} onBack={() => { setBundle(null); go("service"); }} />;
  else if (state.step === "documents" && state.request) body = <DocumentsStep request={state.request} onChanged={(slot) => dispatch({ type: "slotUpdated", slot })} onBack={() => go("details")} onNext={() => go("review")} transport={uploadTransport} />;
  else if (state.step === "review" && state.request && chosen)
    body = (
      <>
        <AuthorisationBanner />
        <ReviewStep request={state.request} service={chosen} title={title} onBack={() => go("documents")} onNext={(n) => { setInvoiceNumber(n); go("pay"); }} onDone={() => go("done")} />
      </>
    );
  else if (state.step === "pay" && state.request && chosen && invoiceNumber)
    body = <PayStep request={state.request} service={chosen} invoiceNumber={invoiceNumber} onBack={() => go("review")} onPaid={(r) => { setPayment(r); go("done"); }} />;
  else if (state.step === "done" && state.request) body = <DoneStep request={state.request} payment={payment} onAnother={reset} />;
  else body = <Skeleton height={240} />;

  const showHead = state.step !== "service" && state.step !== "done";
  const prog = (stepNo / 5) * 100;
  return (
    <div id="wiz" data-testid="apply-flow">
      {showHead || state.step === "service" ? (
        <div className="wiz-top">
          <div className="row">
            <span>{t("apply.stepOf", { n: formatNumber(stepNo, locale), total: formatNumber(5, locale) })}</span>
            <b style={{ color: "var(--ink)" }}>{labels[(state.step === "done" ? "pay" : state.step) as (typeof ORDER)[number]]}</b>
          </div>
          <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog} aria-label={ta("stepsLabel")}>
            <i style={{ width: `${prog}%` }} />
          </div>
         
        </div>
      ) : null}
      <div aria-live="polite" className="wiz-body">{body}</div>
    </div>
  );
}
