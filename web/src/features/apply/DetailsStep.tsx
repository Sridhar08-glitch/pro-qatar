"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Textarea, RadioGroup } from "@/components/ui/forms/Input";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/components/auth/AuthProvider";
import { requestsApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import type { CreateRequestInput, Service, ServiceRequest } from "@/lib/api/types";
import { pick, type Locale } from "@/lib/i18n/config";
import s from "./ApplyWizard.module.css";

export function DetailsStep({ service, onCreated, onBack }: { service: Service; onCreated: (r: ServiceRequest) => void; onBack: () => void }) {
  const t = useTranslations("apply.details");
  const locale = useLocale() as Locale;
  const toast = useToast();
  const { user } = useAuth();
  const family = useQuery({ queryKey: ["family"], queryFn: ({ signal }) => requestsApi.listFamily(signal) });
  const [subject, setSubject] = useState("self");
  const [delivery, setDelivery] = useState<"courier" | "pickup">("courier");
  const [notes, setNotes] = useState("");

  const create = useMutation({
    mutationFn: (input: CreateRequestInput) => requestsApi.createRequest(input),
    onSuccess: onCreated,
    onError: (e) => {
      const code = isApiError(e) ? e.code : "";
      toast.error(t("failed"), code === "quote_required" ? t("quoteRequired") : e instanceof Error ? e.message : undefined);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ service: service.id, family_ids: subject === "self" ? undefined : [Number(subject)], note: notes.trim() || undefined, delivery: { method: delivery } });
  };

  return (
    <form className={s.panel} onSubmit={submit} noValidate aria-labelledby="details-h">
      <div>
        <h2 id="details-h">{t("title")}</h2>
        <p className={s.lead}>{t("lead", { service: pick(service.name, locale) })}</p>
      </div>
      <RadioGroup
        legend={t("who")}
        name="subject"
        value={subject}
        onChange={setSubject}
        options={[
          { value: "self", label: t("me"), hint: user?.name },
          ...(family.data ?? []).map((m) => ({ value: String(m.id), label: pick(m.name, locale), hint: t(`relation.${m.relation}`) })),
        ]}
      />
      <RadioGroup
        legend={t("delivery")}
        name="delivery"
        value={delivery}
        onChange={(v) => setDelivery(v as "courier" | "pickup")}
        options={[
          { value: "courier", label: t("deliveryHome"), hint: t("deliveryHomeHint") },
          { value: "pickup", label: t("deliveryPickup"), hint: t("deliveryPickupHint") },
        ]}
      />
      <Textarea label={t("notes")} optional value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      <div className={s.actions}>
        <Button variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <div className={s.end}>
          <Button type="submit" iconEnd="arrow" loading={create.isPending}>
            {t("continue")}
          </Button>
        </div>
      </div>
    </form>
  );
}
