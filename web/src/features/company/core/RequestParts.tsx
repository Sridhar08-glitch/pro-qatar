"use client";
import { useTranslations } from "next-intl";
import { REQUEST_STATUS_TONE } from "@/config/constants";
import type { ServiceRequest } from "@/lib/api/types";
import { Chip } from "../kit";

/** Status of a request for the company: a pending approval wins over the workflow status. */
export function ReqStatusChip({ r }: { r: Pick<ServiceRequest, "status" | "approval"> }) {
  const t = useTranslations("status.request");
  const tc = useTranslations("company.core.requests");
  if (r.approval.status === "pending") return <Chip tone="warn">{tc("awaitingApproval")}</Chip>;
  if (r.approval.status === "rejected") return <Chip tone="bad">{tc("rejected")}</Chip>;
  const tone = REQUEST_STATUS_TONE[r.status];
  return <Chip tone={tone === "neutral" ? undefined : tone}>{t(r.status)}</Chip>;
}

/** Six little bars: done, current, todo (demo .minitrk). */
export function MiniTrack({ stage, done, label }: { stage: number; done: boolean; label: string }) {
  return (
    <span className="minitrk" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <i key={i} className={i < stage || done ? "d" : i === stage ? "n" : ""} />
      ))}
    </span>
  );
}
