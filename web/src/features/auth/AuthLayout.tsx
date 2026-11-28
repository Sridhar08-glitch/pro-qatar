"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/shell/Logo";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { LanguageToggle, ThemeToggle } from "@/components/ui/Toggles";
import s from "./AuthLayout.module.css";

export function AuthLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("footer");
  return (
    <div className={s.page}>
      <div>
        <DemoBanner />
        <header className={s.top}>
          <Logo />
          <div className={s.tools}>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>
      </div>
      <main id="main" className={s.main} tabIndex={-1}>
        {children}
      </main>
      <footer className={s.foot}>{t("disclaimer")}</footer>
    </div>
  );
}
export { s as authStyles };
