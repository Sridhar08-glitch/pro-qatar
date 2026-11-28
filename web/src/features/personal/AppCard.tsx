"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { REQUEST_STATUS_TONE } from "@/config/constants";
import type { ServiceRequest } from "@/lib/api/types";
import { requestTitle } from "@/lib/api/types";
import { formatDate, formatNumber } from "@/lib/format";
import { pick, type Locale } from "@/lib/i18n/config";
import { useCat } from "./hooks";
import { Chip, Ico } from "./ui";

export function StatusChip({ status }: { status: ServiceRequest["status"] }) {
  const ts = useTranslations("status.request");
  const tone = REQUEST_STATUS_TONE[status];
  return <Chip tone={tone === "ok" ? "ok" : tone === "warn" ? "warn" : tone === "bad" ? "bad" : "info"}>{ts(status)}</Chip>;
}

export function categoryIcon(cat: ReturnType<typeof useCat>["cat"], id: string | undefined): string {
  return cat?.categories.find((c) => c.id === id)?.icon ?? "file";
}

/** An application as the demo's card: icon, service, person and reference, six-segment progress, stage label, status and expected date. */
export function AppCard({ r, className }: { r: ServiceRequest; className?: string }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { cat } = useCat();
  const title = pick(requestTitle(r), locale);
  const stageLabel = pick(r.stages.find((x) => x.n === r.stage)?.label, locale);
  const who = r.subjects[0]?.name ?? r.owner.name;
  const done = r.stage === 6 || r.status === "done";
  const tone = r.status === "done" || r.status === "ready" ? "ok" : r.status === "needs-docs" ? "warn" : r.status === "on-hold" ? "bad" : "";
  const eta = done ? (r.closed_at ? t("apps.completedOn", { date: formatDate(r.closed_at, locale) }) : t("apps.completed")) : r.eta_date ? t("apps.expected", { date: formatDate(r.eta_date, locale) }) : t("apps.etaTbc");
  return (
    <Link className={`acard ${className ?? ""}`} href={`/me/applications/${r.ref}`} data-testid={`application-${r.ref}`}>
      <div className="row">
        <Ico name={r.bundle ? "briefcase" : categoryIcon(cat, r.service?.category)} tone={tone} />
        <div className="grow">
          <div className="t">{title}</div>
          <div className="who">
            {who} · <span className="mono">{r.ref}</span>
          </div>
        </div>
      </div>
      <div className="mini" role="img" aria-label={t("apps.stageOf", { stage: formatNumber(r.stage, locale), label: stageLabel })}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <i key={i} className={i < r.stage || done ? "d" : i === r.stage ? "n" : ""} />
        ))}
      </div>
      <div className="meta">
        <span>{stageLabel}</span>
      </div>
      <div className="meta">
        <StatusChip status={r.status} />
        <span className="small muted">{eta}</span>
      </div>
    </Link>
  );
}
