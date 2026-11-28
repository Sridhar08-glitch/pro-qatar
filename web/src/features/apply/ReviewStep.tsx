"use client";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { FeeBreakdown } from "@/components/domain/FeeBreakdown";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { requestsApi } from "@/lib/api";
import type { Service, ServiceRequest } from "@/lib/api/types";
import { formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { pricingOf } from "@/lib/billing/pricing";
import { missingSlots } from "./wizard";
import s from "./ApplyWizard.module.css";

export function ReviewStep({ request, service, title, onBack, onNext, onDone }: { request: ServiceRequest; service: Service; /** Overrides the service name (packs show the pack name). */ title?: string; onBack: () => void; onNext: (invoiceNumber: string) => void; onDone: () => void }) {
  const t = useTranslations("apply.review");
  const locale = useLocale() as Locale;
  const number = request.invoices?.[0]?.number;
  const invoiceQ = useQuery({ queryKey: ["invoice", number], queryFn: ({ signal }) => requestsApi.getInvoice(number as string, signal), enabled: !!number });
  const invoice = invoiceQ.data;
  const pricing = invoice ? pricingOf(invoice, service) : null;
  const missing = missingSlots(request).length;
  const days = service.days.min !== null && service.days.max !== null ? t("expectedValue", { min: formatNumber(service.days.min, locale), max: formatNumber(service.days.max, locale) }) : t("expectedTbc");
  return (
    <section className={s.panel} aria-labelledby="review-h">
      <div>
        <h2 id="review-h">{t("title")}</h2>
        <p className={s.lead}>{t("lead")}</p>
      </div>
      <div className={s.sum}>
        <div className={s.sumRow}>
          <span>{t("service")}</span>
          <b>{title ?? pick(service.name, locale)}</b>
        </div>
        <div className={s.sumRow}>
          <span>{t("for")}</span>
          <b>{request.subjects[0]?.name ?? request.owner.name}</b>
        </div>
        <div className={s.sumRow}>
          <span>{t("reference")}</span>
          <b className="mono">{request.ref}</b>
        </div>
        <div className={s.sumRow}>
          <span>{t("expected")}</span>
          <span>{request.eta_date ? `${days} (${formatDate(request.eta_date, locale)})` : days}</span>
        </div>
        <div className={s.sumRow}>
          <span>{t("documents")}</span>
          <span>{missing === 0 ? <Badge tone="ok">{t("allUploaded")}</Badge> : <Badge tone="warn">{t("missing", { count: missing })}</Badge>}</span>
        </div>
      </div>
      {invoiceQ.isLoading ? <Skeleton height={140} /> : null}
      {invoice ? <FeeBreakdown lines={invoice.lines} govStatus={pricing?.govStatus ?? "indicative"} /> : null}
      {request.approval.status === "pending" ? (
        <div className={`${s.banner} ${s.warn}`} role="note">
          <Icon name="shield" size={20} />
          <span>{t("approval")}</span>
        </div>
      ) : null}
      {pricing && !pricing.payable && pricing.reason ? (
        <div className={`${s.banner} ${s.info}`} role="note">
          <Icon name="clock" size={20} />
          <span>{t(`notPayable.${pricing.reason}`)}</span>
        </div>
      ) : null}
      <div className={s.actions}>
        <Button variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <div className={s.end}>
          {pricing?.payable && number ? (
            <Button iconEnd="arrow" onClick={() => onNext(number)}>
              {t("toPayment")}
            </Button>
          ) : (
            <Button iconEnd="arrow" onClick={onDone} disabled={invoiceQ.isLoading}>
              {t("sendRequest")}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
