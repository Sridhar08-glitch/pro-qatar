"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icons";
import { useAuth } from "@/components/auth/AuthProvider";
import { routesOf } from "@/config/routes";
import { hasAnyRole } from "@/config/roles";
import { cx } from "@/lib/util/cx";
import { DashboardShell } from "./DashboardShell";
import s from "./shell.module.css";

/**
 * Individual app: the dashboard shell (side rail on desktop, drawer on tablets) plus, on phones, the app-like bottom tab bar
 * (Home, Applications, Apply, Documents, More) with Apply as the raised centre button. Children are rendered exactly once.
 */
export function PersonalShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const { roles } = useAuth();
  const tabs = useMemo(() => routesOf("personal").filter((r) => r.nav?.tab && hasAnyRole(roles, r.roles)), [roles]);
  const bar = (
    <nav className={s.tabbar} aria-label={t("shell.tabBar")}>
      {tabs.map((r) => {
        const active = path === r.path || path.startsWith(`${r.path}/`);
        const fab = r.id === "personal.apply";
        return (
          <Link key={r.id} href={r.path} className={cx(s.tab, fab && s.fab, active && s.tabActive)} aria-current={active ? "page" : undefined}>
            <span className={s.tabIcon}>
              <Icon name={r.nav?.icon ?? "file"} size={fab ? 26 : 22} />
            </span>
            <span>{t(`routes.${r.id}`)}</span>
          </Link>
        );
      })}
      <Link href="/me/profile" className={cx(s.tab, path.startsWith("/me/profile") && s.tabActive)}>
        <span className={s.tabIcon}>
          <Icon name="menu" size={22} />
        </span>
        <span>{t("shell.more")}</span>
      </Link>
    </nav>
  );
  return (
    <DashboardShell area="personal" tabs={bar}>
      {children}
    </DashboardShell>
  );
}
