"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon, type IconName } from "@/components/ui/icons";
import { LanguageToggle, ThemeToggle } from "@/components/ui/Toggles";
import { homeFor } from "@/config/roles";
import { pick, type Locale } from "@/lib/i18n/config";
import { SiteDialog, DialogClose } from "./SiteDialog";
import { QuotePill, QuoteProvider, useQuote } from "./quote";
import { Arrow, useContactFacts } from "./parts";
import { useSiteCatalogue } from "./hooks";
import "./site.css";
import "./extra.css";

const NAV = [
  ["/services", "services"],
  ["/updates", "updates"],
  ["/estimator", "estimator"],
  ["/pricing", "pricing"],
  ["/track", "track"],
] as const;
const NAV_ALL = [...NAV, ["/packs", "packs"], ["/journeys", "journeys"], ["/#radar", "radar"], ["/trust", "trust"], ["/partners", "partners"], ["/faq", "faq"], ["/contact", "contact"]] as const;
export const DOORS: { href: string; icon: IconName; key: "company" | "personal" | "staff" }[] = [
  { href: "/company/overview", icon: "building", key: "company" },
  { href: "/me/home", icon: "user", key: "personal" },
  { href: "/staff/overview", icon: "lock", key: "staff" },
];

function Logo() {
  return (
    <Link className="logo" href="/">
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="#6a0f2c" />
        <path d="M11 30V19a9 9 0 0 1 18 0v11" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M15.6 21.4l3.3 3.3 5.7-6.2" fill="none" stroke="#c9a24b" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="20" cy="6.4" r="1.7" fill="#e5cf93" />
      </svg>
      <span className="logo-word">
        Pro<b>Qatar</b>
      </span>
    </Link>
  );
}

function Doors({ list }: { list?: boolean }) {
  const t = useTranslations("site.doors");
  return (
    <>
      {DOORS.map((d) =>
        list ? (
          <Link key={d.key} className="btn ghost" href={d.href}>
            <Icon name={d.icon} size={16} />
            {t(`${d.key}.t`)}
          </Link>
        ) : (
          <Link key={d.key} role="menuitem" href={d.href}>
            <Icon name={d.icon} size={18} />
            <span>
              <b>{t(`${d.key}.t`)}</b>
              <small>{t(`${d.key}.d`)}</small>
            </span>
          </Link>
        ),
      )}
    </>
  );
}

function Header() {
  const t = useTranslations("site");
  const path = usePathname();
  const { status, roles } = useAuth();
  const q = useQuote();
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    menuRef.current?.querySelector<HTMLElement>("a")?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);
  const signedIn = status === "authenticated";
  return (
    <header className={`site-header${scrolled ? " sc" : ""}`} id="hdr">
      <div className="wrap hdr">
        <Logo />
        <nav className="nav" aria-label={t("nav.main")}>
          {NAV.map(([href, key]) => (
            <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="hdr-actions">
          <LanguageToggle />
          <ThemeToggle />
          {signedIn ? (
            <Link className="btn ghost" href={homeFor(roles)}>
              <Icon name="user" size={18} />
              <span className="si-t">{t("nav.openApp")}</span>
            </Link>
          ) : (
            <div className="signin" ref={menuRef}>
              <button className="btn ghost" type="button" ref={btnRef} aria-haspopup="true" aria-expanded={menu} onClick={() => setMenu((m) => !m)} id="siBtn">
                <span className="si-i">
                  <Icon name="user" size={18} />
                </span>
                <span className="si-t">{t("nav.signIn")}</span>
                <span className="si-c">
                  <Icon name="chevron-down" size={16} />
                </span>
              </button>
              <div className="menu" role="menu" hidden={!menu} onClick={() => setMenu(false)}>
                <Doors />
              </div>
            </div>
          )}
          <button className="btn primary hide-xs" type="button" onClick={() => q.openQuote()}>
            {t("nav.quote")}
          </button>
          <button className="btn ghost icon burger" type="button" aria-label={t("nav.openMenu")} onClick={() => setDrawer(true)}>
            <Icon name="menu" size={20} />
          </button>
        </div>
      </div>
      <SiteDialog open={drawer} onClose={() => setDrawer(false)} label={t("nav.menu")} side>
        <div className="row between">
          <span className="logo-word">
            Pro<b>Qatar</b>
          </span>
          <DialogClose onClick={() => setDrawer(false)} autoFocus />
        </div>
        <nav className="drawer-nav" aria-label={t("nav.mobile")}>
          {NAV_ALL.map(([href, key]) => (
            <Link key={href} href={href} onClick={() => setDrawer(false)}>
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="stack">
          <div onClick={() => setDrawer(false)} className="stack">
            <Doors list />
          </div>
          <button
            className="btn primary"
            type="button"
            onClick={() => {
              setDrawer(false);
              q.openQuote();
            }}
          >
            {t("nav.quote")}
          </button>
        </div>
      </SiteDialog>
    </header>
  );
}

function SiteFooter() {
  const t = useTranslations("site.footer");
  const tf = useTranslations("footer");
  const tc = useTranslations("site");
  const locale = useLocale() as Locale;
  // The footer reads data that pages may seed into the shared cache while streaming; render it only after mount so the server and client markup always match.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const live = useContactFacts();
  const facts = mounted ? live : { ...live, phone: null, email: null, whatsapp: null, address: null, name: null, loaded: false, configured: false };
  const { catalogue } = useSiteCatalogue();
  const cats = mounted ? (catalogue?.categories ?? []).slice(0, 6) : [];
  return (
    <footer className="site-footer" id="ftr">
      <div className="wrap">
        <div className="ft-grid">
          <div>
            <Logo />
            {facts.name ? <p className="muted small">{facts.name}</p> : null}
            <ul className="ft-contact">
              {facts.phone ? (
                <li>
                  <a href={`tel:${facts.phone.replace(/\s/g, "")}`} dir="ltr">
                    {facts.phone}
                  </a>
                </li>
              ) : null}
              {facts.whatsapp ? (
                <li>
                  <a href={facts.whatsapp} target="_blank" rel="noopener noreferrer">
                    {tf("whatsapp")}
                  </a>
                </li>
              ) : null}
              {facts.email ? (
                <li>
                  <a href={`mailto:${facts.email}`} dir="ltr">
                    {facts.email}
                  </a>
                </li>
              ) : null}
              {facts.address ? <li>{facts.address}</li> : null}
            </ul>
            {facts.loaded && !facts.configured ? <p className="muted small">{tf("notConfigured")}</p> : null}
          </div>
          <nav aria-label={t("servicesNav")}>
            <h4>{t("servicesNav")}</h4>
            {cats.map((c) => (
              <Link key={c.id} href={`/services?cat=${encodeURIComponent(c.id)}`}>
                {pick(c.name, locale)}
              </Link>
            ))}
          </nav>
          <nav aria-label={t("explore")}>
            <h4>{t("explore")}</h4>
            <Link href="/packs">{tc("nav.packs")}</Link>
            <Link href="/journeys">{tc("nav.journeys")}</Link>
            <Link href="/estimator">{tc("nav.estimator")}</Link>
            <Link href="/pricing">{tc("nav.pricing")}</Link>
            <Link href="/trust">{tc("nav.trust")}</Link>
            <Link href="/partners">{tc("nav.partners")}</Link>
            <Link href="/faq">{tc("nav.faq")}</Link>
            <Link href="/contact">{tc("nav.contact")}</Link>
          </nav>
          <nav aria-label={t("signIn")}>
            <h4>{t("signIn")}</h4>
            <Link href="/login">{tc("nav.signIn")}</Link>
            <Link href="/register/company">{t("registerCompany")}</Link>
            <Link href="/register/individual">{t("registerIndividual")}</Link>
          </nav>
        </div>
        <p className="disclaimer">{tf("disclaimer")}</p>
        <p className="tiny muted">{t("copyright", { year: new Date().getFullYear(), name: facts.name ?? "ProQatar" })}</p>
      </div>
    </footer>
  );
}

/** Public site frame: skip link, demo banner, header, main, footer and the floating quote pill, with the quote basket provider. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const t = useTranslations("common");
  return (
    <div className="pqsite">
      <QuoteProvider>
        <a className="skip" href="#main">
          {t("skipToContent")}
        </a>
        <DemoBanner />
        <Header />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
        <QuotePill />
      </QuoteProvider>
    </div>
  );
}

export { Arrow };
