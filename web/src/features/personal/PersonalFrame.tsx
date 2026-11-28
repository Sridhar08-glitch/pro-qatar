"use client";
import "./personal.css";
import "./personal.extra.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Icon, type IconName } from "@/components/ui/icons";
import { WORKSPACE_HOME } from "@/config/roles";
import { useNotifications } from "@/hooks/useNotifications";
import { useBusinessProfile } from "@/hooks/useSystem";
import { formatDate, formatNumber } from "@/lib/format";
import { LOCALE_COOKIE, pick, type Locale } from "@/lib/i18n/config";
import { cx } from "@/lib/util/cx";
import { useBadges } from "./hooks";
import { Chip, Ico, Sheet } from "./ui";

interface NavItem {
  key: string;
  href: string;
  icon: IconName;
}
const NAV: NavItem[] = [
  { key: "home", href: "/me/home", icon: "home" },
  { key: "applications", href: "/me/applications", icon: "file" },
  { key: "apply", href: "/me/apply", icon: "plus" },
  { key: "requests", href: "/me/requested-documents", icon: "upload" },
  { key: "updates", href: "/me/updates", icon: "flag" },
  { key: "documents", href: "/me/documents", icon: "id" },
  { key: "family", href: "/me/family", icon: "users" },
  { key: "payments", href: "/me/payments", icon: "receipt" },
  { key: "messages", href: "/me/messages", icon: "chat" },
  { key: "profile", href: "/me/profile", icon: "user" },
];
const MORE = ["updates", "documents", "family", "payments", "messages", "profile"];

function Logo({ href = "/me/home" }: { href?: string }) {
  const t = useTranslations("personal");
  return (
    <Link className="logo" href={href}>
      <span className="mk">
        <svg width="18" height="18" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 25V8h8a5.5 5.5 0 0 1 0 11h-5" />
        </svg>
      </span>
      <span>
        ProQatar<small>{t("shell.forYou")}</small>
      </span>
    </Link>
  );
}

export function WhatsAppButton({ small, className }: { small?: boolean; className?: string }) {
  const t = useTranslations("personal");
  const biz = useBusinessProfile();
  const number = biz.data?.whatsapp?.replace(/\D/g, "");
  if (!number) {
    return (
      <span className="tiny muted" role="note">
        {t("shell.waNotConfigured")}
      </span>
    );
  }
  return (
    <a className={cx("btn whatsapp", small && "sm", className)} href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer">
      <Icon name="whatsapp" size={16} /> {t("shell.whatsapp")}
    </a>
  );
}

function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const { items, markAllRead, isLoading } = useNotifications();
  const icon: Record<string, IconName> = { ok: "check-circle", warn: "alert", bad: "alert", info: "clock" };
  return (
    <Sheet title={t("notifications.title")} onClose={onClose}>
      {isLoading ? <p role="status">{t("common.loading")}</p> : null}
      {!isLoading && items.length === 0 ? (
        <div className="empty">
          <Ico name="bell" size={28} />
          <h3>{t("notifications.emptyTitle")}</h3>
          <p>{t("notifications.emptyText")}</p>
        </div>
      ) : null}
      {items.length > 0 ? (
        <>
          <div className="nlist" role="list">
            {items.slice(0, 30).map((n) => (
              <div className="nitem" role="listitem" key={n.id}>
                <Ico name={icon[n.tone] ?? "bell"} tone={n.tone} size={18} />
                <div className="grow">
                  <div style={{ fontWeight: n.read ? 400 : 650 }}>{pick(n.title, locale)}</div>
                  {pick(n.body, locale) ? <div className="small muted">{pick(n.body, locale)}</div> : null}
                  <div className="w">{formatDate(n.created_at, locale)}</div>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="btn ghost" onClick={() => markAllRead()}>
            {t("notifications.markAll")}
          </button>
        </>
      ) : null}
    </Sheet>
  );
}

function MoreSheet({ onClose, badges }: { onClose: () => void; badges: Record<string, number> }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  return (
    <Sheet title={t("shell.more")} onClose={onClose}>
      <div className="card menu" style={{ boxShadow: "none" }}>
        {NAV.filter((n) => MORE.includes(n.key)).map((n) => (
          <Link key={n.key} className="rcpt" href={n.href} onClick={onClose} style={{ textDecoration: "none" }}>
            <Ico name={n.icon} size={20} />
            <div className="grow">
              <div className="t">{t(`nav.${n.key}`)}</div>
            </div>
            {badges[n.key] ? <i className="badge inl">{formatNumber(badges[n.key] ?? 0, locale)}</i> : null}
            <span className="flip">
              <Icon name="chevron-right" size={18} />
            </span>
          </Link>
        ))}
      </div>
      <div className="row">
        <WhatsAppButton className="grow" />
      </div>
    </Sheet>
  );
}

function SwitchSheet({ onClose }: { onClose: () => void }) {
  const t = useTranslations("personal");
  const router = useRouter();
  const { workspaces } = useAuth();
  const icon: Record<string, IconName> = { company: "building", personal: "user", staff: "shield" };
  return (
    <Sheet title={t("switch.title")} onClose={onClose}>
      <div className="card menu" style={{ boxShadow: "none" }}>
        {workspaces.map((w) => (
          <button
            key={w}
            type="button"
            className="rcpt"
            aria-current={w === "personal" ? "page" : undefined}
            onClick={() => {
              onClose();
              router.push(WORKSPACE_HOME[w]);
            }}
          >
            <Ico name={icon[w] ?? "user"} tone={w === "personal" ? "gold" : ""} size={20} />
            <div className="grow">
              <div className="t">{t(`switch.${w}`)}</div>
            </div>
            {w === "personal" ? <Chip tone="ok">{t("switch.current")}</Chip> : null}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** The individual app frame: desktop rail, top bar (language, theme, notifications), phone tab bar with the raised Apply button. */
export function PersonalFrame({ children }: { children: ReactNode }) {
  const t = useTranslations("personal");
  const locale = useLocale() as Locale;
  const path = usePathname();
  const router = useRouter();
  const { workspaces } = useAuth();
  const { resolved, toggle } = useTheme();
  const { unread } = useNotifications();
  const badges = useBadges();
  const [sheet, setSheet] = useState<null | "more" | "bell" | "switch">(null);
  const counts: Record<string, number> = { requests: badges.todo, updates: badges.newUpdates };
  const activeKey = NAV.find((n) => path === n.href || path.startsWith(`${n.href}/`))?.key ?? "home";
  const deep = path.split("/").filter(Boolean).length > 2 || activeKey === "apply";
  const title = path.startsWith("/me/applications/") ? t("nav.application") : t(`nav.${activeKey}`);
  const switchLang = () => {
    document.cookie = `${LOCALE_COOKIE}=${locale === "ar" ? "en" : "ar"}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  const moreActive = MORE.includes(activeKey);
  const tab = (k: string, label?: string) => {
    const n = NAV.find((x) => x.key === k)!;
    const c = counts[k] ?? 0;
    return (
      <Link key={k} href={n.href} aria-current={activeKey === k ? "page" : undefined}>
        <Icon name={n.icon} size={22} />
        <span>{label ?? t(`nav.${k}`)}</span>
        {c ? (
          <i className="badge" role="img" aria-label={t("shell.todoBadge", { count: c })}>
            {formatNumber(c, locale)}
          </i>
        ) : null}
      </Link>
    );
  };
  return (
    <div className="pe">
      <div className="app">
        <a className="skip" href="#main">
          {t("shell.skip")}
        </a>
        <aside className="rail" aria-label={t("shell.sidebar")}>
          <Logo />
          <nav aria-label={t("shell.main")} style={{ display: "grid", gap: 4 }}>
            {NAV.map((n, i) => (
              <span key={n.key} style={{ display: "contents" }}>
                {i === 5 ? <div className="sep" /> : null}
                <Link className="nv" href={n.href} aria-current={activeKey === n.key ? "page" : undefined}>
                  <Icon name={n.icon} size={20} />
                  <span>{t(`nav.${n.key}`)}</span>
                  {counts[n.key] ? <i className="badge">{formatNumber(counts[n.key] ?? 0, locale)}</i> : null}
                </Link>
              </span>
            ))}
          </nav>
          <div className="help">
            <b>{t("shell.helpTitle")}</b>
            <span>{t("shell.helpText")}</span>
            <WhatsAppButton small />
          </div>
        </aside>
        <div className="col">
          <DemoBanner />
          <header className="top" id="top">
            {deep ? (
              <button type="button" className="ibtn back m" aria-label={t("common.back")} onClick={() => (path.startsWith("/me/applications/") ? router.push("/me/applications") : router.back())}>
                <span className="flip" style={{ transform: locale === "ar" ? "none" : "scaleX(-1)" }}>
                  <Icon name="chevron-right" size={22} />
                </span>
              </button>
            ) : (
              <Logo />
            )}
            {deep ? <div className="title">{title}</div> : <div className="grow" />}
            <div className="tools">
              <button type="button" className="ibtn lang" onClick={switchLang} lang={locale === "ar" ? "en" : "ar"} title={t("shell.switchLanguage")} data-testid="language-toggle">
                {locale === "ar" ? "English" : "العربية"}
              </button>
              {workspaces.length > 1 ? (
                <button type="button" className="ibtn" aria-haspopup="dialog" aria-label={t("switch.label")} onClick={() => setSheet("switch")}>
                  <Icon name="settings" size={20} />
                </button>
              ) : null}
              <button type="button" className="ibtn" aria-label={t("shell.switchTheme")} onClick={toggle} data-testid="theme-toggle">
                <Icon name={resolved === "dark" ? "sun" : "moon"} size={20} />
              </button>
              <button type="button" className="ibtn" aria-haspopup="dialog" aria-label={unread ? t("notifications.labelUnread", { count: unread }) : t("notifications.title")} onClick={() => setSheet("bell")} data-testid="notifications-button">
                <Icon name="bell" size={20} />
                {unread ? <i className="dot" /> : null}
              </button>
            </div>
          </header>
          <main id="main" className="view" tabIndex={-1}>
            {children}
          </main>
        </div>
        <nav className="tabbar" aria-label={t("shell.tabBar")}>
          {tab("home")}
          {tab("applications")}
          <Link className="fab" href="/me/apply" aria-label={t("shell.applyFab")} aria-current={activeKey === "apply" ? "page" : undefined}>
            <span className="c">
              <Icon name="plus" size={26} />
            </span>
            <span className="l">{t("nav.applyShort")}</span>
          </Link>
          {tab("requests", t("nav.requestsShort"))}
          <button type="button" className={cx("tb", moreActive && "on")} aria-haspopup="dialog" onClick={() => setSheet("more")} data-nav="more">
            <Icon name="menu" size={22} />
            <span>{t("shell.more")}</span>
            {badges.newUpdates ? <i className="badge dotb" role="img" aria-label={t("shell.newUpdatesBadge", { count: badges.newUpdates })} /> : null}
          </button>
        </nav>
      </div>
      {sheet === "more" ? <MoreSheet onClose={() => setSheet(null)} badges={counts} /> : null}
      {sheet === "bell" ? <NotificationsSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "switch" ? <SwitchSheet onClose={() => setSheet(null)} /> : null}
    </div>
  );
}
