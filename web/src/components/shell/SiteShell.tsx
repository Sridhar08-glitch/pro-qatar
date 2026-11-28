"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, IconButton } from "@/components/ui/Button";
import { LanguageToggle, ThemeToggle } from "@/components/ui/Toggles";
import { useAuth } from "@/components/auth/AuthProvider";
import { homeFor } from "@/config/roles";
import { cx } from "@/lib/util/cx";
import { DemoBanner } from "./DemoBanner";
import { Footer } from "./Footer";
import { Logo } from "./Logo";
import s from "./shell.module.css";

const NAV = [
  { href: "/services", key: "services" },
  { href: "/packs", key: "packs" },
  { href: "/journeys", key: "journeys" },
  { href: "/estimator", key: "estimator" },
  { href: "/pricing", key: "pricing" },
  { href: "/track", key: "track" },
  { href: "/contact", key: "contact" },
] as const;

/** Public site shell: sticky header (nav, language/theme toggles, sign in / get started, mobile menu) and footer with the disclaimer. */
export function SiteShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { status, roles } = useAuth();
  return (
    <div className={s.siteApp}>
      <a className="skip" href="#main">
        {t("common.skipToContent")}
      </a>
      <DemoBanner />
      <header className={s.siteHeader}>
        <div className={s.siteBar}>
          <Logo />
          <nav aria-label={t("shell.mainNavigation")} className={cx(s.siteNav, open && s.siteNavOpen)} id="site-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cx(s.siteLink, path.startsWith(n.href) && s.siteLinkActive)} aria-current={path.startsWith(n.href) ? "page" : undefined} onClick={() => setOpen(false)}>
                {t(`site.nav.${n.key}`)}
              </Link>
            ))}
          </nav>
          <div className={s.siteTools}>
            <LanguageToggle />
            <ThemeToggle />
            {status === "authenticated" ? (
              <Button href={homeFor(roles)} size="sm">
                {t("site.nav.openApp")}
              </Button>
            ) : (
              <>
                <span className={s.hideSm}>
                  <Button href="/login" variant="ghost" size="sm">
                    {t("site.nav.signIn")}
                  </Button>
                </span>
                <Button href="/register/company" size="sm">
                  {t("site.nav.getStarted")}
                </Button>
              </>
            )}
            <IconButton icon={open ? "x" : "menu"} label={t("shell.openMenu")} className={s.siteMenuBtn} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={s.siteMain}>
        {children}
      </main>
      <Footer variant="site" />
    </div>
  );
}
