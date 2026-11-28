"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/Dialog";
import { IconButton, Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { CommandPalette, useCommandShortcut, type Command } from "@/components/ui/CommandPalette";
import { LanguageToggle, ThemeToggle } from "@/components/ui/Toggles";
import { useAuth } from "@/components/auth/AuthProvider";
import { routesOf, type Area } from "@/config/routes";
import { hasAnyRole, type Workspace } from "@/config/roles";
import { cx } from "@/lib/util/cx";
import { DemoBanner } from "./DemoBanner";
import { Footer } from "./Footer";
import { Logo } from "./Logo";
import { NotificationsPanel } from "./NotificationsPanel";
import { UserMenu } from "./UserMenu";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import s from "./shell.module.css";

type DashArea = Exclude<Area, "site" | "auth">;
const WS: Record<DashArea, Workspace> = { company: "company", personal: "personal", staff: "staff" };
const SECTION_ORDER: Record<DashArea, string[]> = { company: ["workspace", "money", "company"], personal: ["main", "more"], staff: ["work", "money", "manage"] };

function useNav(area: DashArea) {
  const { roles } = useAuth();
  return useMemo(() => {
    const items = routesOf(area).filter((r) => r.nav && hasAnyRole(roles, r.roles));
    return SECTION_ORDER[area].map((section) => ({ section, items: items.filter((r) => r.nav?.section === section) })).filter((g) => g.items.length > 0);
  }, [area, roles]);
}

function NavList({ area, onNavigate }: { area: DashArea; onNavigate?: () => void }) {
  const t = useTranslations();
  const path = usePathname();
  const groups = useNav(area);
  return (
    <nav aria-label={t("shell.mainNavigation")} className={s.nav}>
      {groups.map((g) => (
        <div key={g.section} className={s.navGroup}>
          <div className={s.navHeading}>{t(`nav.sections.${g.section}`)}</div>
          <ul>
            {g.items.map((r) => {
              const active = path === r.path || path.startsWith(`${r.path}/`);
              return (
                <li key={r.id}>
                  <Link href={r.path} className={cx(s.navLink, active && s.navActive)} aria-current={active ? "page" : undefined} onClick={onNavigate}>
                    <Icon name={r.nav?.icon ?? "file"} size={20} />
                    {t(`routes.${r.id}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Dashboard shell used by company, personal (desktop rail) and staff: white sidebar with hairline border, top bar with search
 * (command palette, Ctrl/Cmd+K), notifications, language/theme, workspace switcher, user menu, responsive drawer.
 */
export function DashboardShell({ area, children, brand, tabs, sidebarTop, extraCommands, toolsStart }: { area: DashArea; children: ReactNode; brand?: string; tabs?: ReactNode; sidebarTop?: ReactNode; extraCommands?: Command[]; toolsStart?: ReactNode }) {
  const t = useTranslations();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const groups = useNav(area);
  useCommandShortcut(() => setPalette(true), true);
  const commands: Command[] = useMemo(
    () => groups.flatMap((g) => g.items.map<Command>((r) => ({ id: r.id, label: t(`routes.${r.id}`), group: t("palette.pages"), icon: r.nav?.icon, run: () => router.push(r.path) }))),
    [groups, t, router],
  );
  const allCommands = useMemo(() => (extraCommands ? [...commands, ...extraCommands] : commands), [commands, extraCommands]);
  return (
    <div className={cx(s.app, !!tabs && s.withTabs)} data-area={area}>
      <a className="skip" href="#main">
        {t("common.skipToContent")}
      </a>
      <aside className={s.sidebar}>
        <div className={s.sideTop}>
          <Logo href={`/${area === "personal" ? "me/home" : `${area}/overview`}`} name={brand} sub={t(`shell.portal.${area}`)} />
        </div>
        {sidebarTop}
        <NavList area={area} />
      </aside>
      <Drawer open={drawer} onClose={() => setDrawer(false)} side="start" title={t(`shell.portal.${area}`)}>
        <NavList area={area} onNavigate={() => setDrawer(false)} />
      </Drawer>
      <div className={s.col}>
        <DemoBanner />
        <header className={s.top}>
          <IconButton icon="menu" label={t("shell.openMenu")} className={s.menuBtn} onClick={() => setDrawer(true)} />
          <button type="button" className={s.searchBtn} onClick={() => setPalette(true)}>
            <Icon name="search" size={18} />
            <span>{t("shell.searchPlaceholder")}</span>
            <kbd aria-hidden="true">Ctrl K</kbd>
          </button>
          <div className={s.tools}>
            {toolsStart ? <span className={s.hideSm}>{toolsStart}</span> : null}
            <span className={s.hideSm}>
              <WorkspaceSwitcher active={WS[area]} />
            </span>
            <NotificationsPanel />
            <span className={s.hideSm}>
              <LanguageToggle />
            </span>
            <ThemeToggle />
            <UserMenu active={WS[area]} />
          </div>
        </header>
        <main id="main" className={s.main} tabIndex={-1}>
          {children}
        </main>
        <Footer variant="app" />
      </div>
      {tabs}
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={allCommands} />
    </div>
  );
}
export { Button };
