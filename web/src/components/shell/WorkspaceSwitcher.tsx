"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu } from "@/components/ui/Popover";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/components/auth/AuthProvider";
import { WORKSPACE_HOME, type Workspace } from "@/config/roles";

/** Role switcher: one account can open the company, personal and staff apps. Hidden when there is only one. */
export function WorkspaceSwitcher({ active }: { active: Workspace }) {
  const t = useTranslations("shell");
  const router = useRouter();
  const { workspaces } = useAuth();
  if (workspaces.length < 2) return null;
  return (
    <Menu
      label={t("switchWorkspace")}
      items={workspaces.map((w) => ({ id: w, label: t(`workspace.${w}`), icon: w === active ? "check" : "arrow", onSelect: () => router.push(WORKSPACE_HOME[w]) }))}
      trigger={(p) => (
        <Button variant="ghost" size="sm" iconEnd="chevron-down" {...p}>
          {t(`workspace.${active}`)}
        </Button>
      )}
    />
  );
}
