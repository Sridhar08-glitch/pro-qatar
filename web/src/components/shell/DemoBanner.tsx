"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSystemStatus } from "@/hooks/useSystem";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/ui/icons";
import s from "./shell.module.css";

/** Shown when the API reports demo_mode: sample data is loaded. Staff get a link to the purge screen. */
export function DemoBanner() {
  const t = useTranslations("demo");
  const { data } = useSystemStatus();
  const { roles } = useAuth();
  if (!data?.demo_mode) return null;
  const isStaff = roles.some((r) => r.startsWith("staff_"));
  return (
    <div className={s.demo} role="status">
      <Icon name="alert" size={16} />
      <span>{t("loaded")}</span>
      {isStaff ? (
        <Link href="/staff/platform">{t("purge")}</Link>
      ) : null}
    </div>
  );
}
