"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { ProgressBar } from "@/components/ui/Progress";
import type { UploadTransport } from "@/lib/api/endpoints/documents";
import type { DocumentSlot as Slot, ServiceRequest } from "@/lib/api/types";
import { DocumentSlot } from "./DocumentSlot";
import { missingSlots } from "./wizard";
import s from "./ApplyWizard.module.css";

export function DocumentsStep({ request, onChanged, onBack, onNext, transport }: { request: ServiceRequest; onChanged: (slot: Slot) => void; onBack: () => void; onNext: () => void; transport?: UploadTransport }) {
  const t = useTranslations("apply.documents");
  const docs = request.documents ?? [];
  const required = docs.filter((d) => d.required);
  const done = required.length - missingSlots(request).length;
  const missing = required.length - done;
  return (
    <section className={s.panel} aria-labelledby="docs-h">
      <div>
        <h2 id="docs-h">{t("title")}</h2>
        <p className={s.lead}>{t("lead")}</p>
      </div>
      {required.length > 0 ? <ProgressBar value={(done / required.length) * 100} label={t("progress", { done, total: required.length })} tone={missing === 0 ? "ok" : "neutral"} /> : null}
      {docs.length === 0 ? (
        <div className={`${s.banner} ${s.ok}`}>
          <Icon name="check-circle" size={20} />
          <span>{t("noneRequired")}</span>
        </div>
      ) : (
        <div className={s.slots}>
          {docs.map((d) => (
            <DocumentSlot key={d.id} reference={request.ref} doc={d} onChanged={onChanged} transport={transport} />
          ))}
        </div>
      )}
      {missing > 0 ? (
        <div className={`${s.banner} ${s.info}`} role="status">
          <Icon name="clock" size={20} />
          <span>{t("missing", { count: missing })}</span>
        </div>
      ) : (
        <div className={`${s.banner} ${s.ok}`} role="status">
          <Icon name="check-circle" size={20} />
          <span>{t("allUploaded")}</span>
        </div>
      )}
      <div className={s.actions}>
        <Button variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <div className={s.end}>
          <Button iconEnd="arrow" onClick={onNext}>
            {t("continue")}
          </Button>
        </div>
      </div>
    </section>
  );
}
