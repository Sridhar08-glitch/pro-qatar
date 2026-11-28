"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCompany, type Permission } from "./CompanyProvider";

/** Role based visibility inside the acting company: renders children only when the membership holds ANY of the permissions. */
export function RequirePerm({ any, children }: { any: Permission[]; children: ReactNode }) {
  const t = useTranslations("guard");
  const { ready, can } = useCompany();
  if (!ready) return <Skeleton height={120} />;
  if (!any.some((p) => can(p))) return <EmptyState icon="lock" title={t("forbiddenTitle")} text={t("forbiddenText")} action={<Button href="/company/overview" variant="soft">{t("goHome")}</Button>} />;
  return <>{children}</>;
}
