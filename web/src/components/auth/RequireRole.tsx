"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Role } from "@/config/roles";
import { homeFor } from "@/config/roles";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { useAuth } from "./AuthProvider";

/**
 * Client guard (the middleware is the first line, the API the real one). Redirects anonymous users to /login?next=...
 * and shows a "not allowed" state when the role does not fit.
 */
export function RequireRole({ roles, children }: { roles?: readonly Role[]; children: ReactNode }) {
  const t = useTranslations("guard");
  const { status, hasRole, roles: mine } = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (status === "anonymous") router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [status, router, path]);
  if (status === "loading" || status === "anonymous") {
    return (
      <div style={{ padding: 24, display: "grid", gap: 12 }} role="status" aria-busy="true">
        <span className="sr-only">{t("loading")}</span>
        <Skeleton height={32} width="40%" />
        <Skeleton height={120} />
      </div>
    );
  }
  if (!hasRole(roles)) {
    return (
      <div style={{ padding: 24 }}>
        <EmptyState icon="lock" title={t("forbiddenTitle")} text={t("forbiddenText")} action={<Button href={homeFor(mine)} variant="soft">{t("goHome")}</Button>} />
      </div>
    );
  }
  return <>{children}</>;
}
