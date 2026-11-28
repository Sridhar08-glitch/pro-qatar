"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/Avatar";
import { Menu, type MenuItem } from "@/components/ui/Popover";
import { useAuth } from "@/components/auth/AuthProvider";
import { WORKSPACE_HOME, type Workspace } from "@/config/roles";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import s from "./shell.module.css";

/** Role/workspace switcher (only when the account has several) and the user menu with sign out. */
export function UserMenu({ active }: { active?: Workspace }) {
  const t = useTranslations("shell");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const { user, workspaces, signOut } = useAuth();
  if (!user) return null;
  const items: MenuItem[] = [
    ...workspaces
      .filter((w) => w !== active)
      .map<MenuItem>((w) => ({ id: `ws-${w}`, label: t("switchTo", { workspace: t(`workspace.${w}`) }), icon: "refresh", onSelect: () => router.push(WORKSPACE_HOME[w]) })),
    {
      id: "lang",
      label: `${tc("switchLanguage")}: ${locale === "ar" ? "English" : "العربية"}`,
      icon: "globe",
      separatorBefore: workspaces.length > 1,
      onSelect: () => {
        document.cookie = `${LOCALE_COOKIE}=${locale === "ar" ? "en" : "ar"}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      },
    },
    {
      id: "out",
      label: t("signOut"),
      icon: "lock",
      onSelect: () => void signOut(false).then(() => router.replace("/login")),
    },
    { id: "out-all", label: t("signOutEverywhere"), icon: "x", danger: true, onSelect: () => void signOut(true).then(() => router.replace("/login")) },
  ];
  return (
    <Menu
      label={t("userMenu")}
      items={items}
      trigger={(p) => (
        <button type="button" className={s.userBtn} {...p} aria-label={`${user.name.split(" ")[0]}, ${t("userMenu")}`} data-testid="user-menu">
          <Avatar name={user.name} size="sm" decorative />
          <span className={s.userName}>{user.name.split(" ")[0]}</span>
        </button>
      )}
    />
  );
}
