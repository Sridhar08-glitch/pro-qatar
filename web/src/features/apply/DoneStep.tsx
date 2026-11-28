"use client";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { Tracker } from "@/components/ui/Stepper";
import type { PaymentResult, ServiceRequest } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { missingSlots } from "./wizard";
import s from "./ApplyWizard.module.css";

export function DoneStep({ request, payment, onAnother }: { request: ServiceRequest; payment: PaymentResult | null; onAnother: () => void }) {
  const t = useTranslations("apply.done");
  const locale = useLocale() as Locale;
  const missing = missingSlots(request).length;
  const state = payment ? (payment.invoice.status === "paid" ? "paid" : "pending") : "quote";
  return (
    <section className={s.done} aria-labelledby="done-h" data-testid="apply-done">
      <span className={s.tick}>
        <Icon name="check-circle" size={34} />
      </span>
      <div>
        <h2 id="done-h">{t(`title.${state}`)}</h2>
        <p className={s.lead}>{t(`text.${state}`)}</p>
      </div>
      <div>
        <div className="muted small">{t("reference")}</div>
        <div className={s.ref} data-testid="request-reference">
          {request.ref}
        </div>
      </div>
      <div style={{ width: "100%", maxWidth: 720 }}>
        <Tracker stages={request.stages} stage={request.stage} eta={request.eta_date ? formatDate(request.eta_date, locale) : null} />
      </div>
      {missing > 0 ? (
        <div className={`${s.banner} ${s.warn}`} role="note" style={{ textAlign: "start" }}>
          <Icon name="clock" size={20} />
          <span>{t("missingDocs", { count: missing })}</span>
        </div>
      ) : null}
      <div className={s.actions} style={{ justifyContent: "center" }}>
        <Button href={`/me/applications/${request.ref}`} variant="primary">
          {t("viewApplication")}
        </Button>
        <Button variant="ghost" onClick={onAnother}>
          {t("another")}
        </Button>
      </div>
    </section>
  );
}
