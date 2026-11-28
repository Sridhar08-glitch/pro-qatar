"use client";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { REQUEST_STATUS_TONE, type RequestStatus } from "@/config/constants";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const t = useTranslations("status.request");
  return <Badge tone={REQUEST_STATUS_TONE[status] ?? "neutral"}>{t(status)}</Badge>;
}
