"use client";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { Menu } from "@/components/ui/Popover";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/ui/icons";
import { pick, type Locale } from "@/lib/i18n/config";
import { initialsOf, hueOf } from "@/lib/format";
import { useCompany } from "./CompanyProvider";

/** Sidebar company switcher (demo: .cosw). Several memberships -> menu; one -> a static card. X-Company-Id is applied by the API client inside /company/* only. */
export function CompanySwitcher() {
  const t = useTranslations("company.shell");
  const locale = useLocale() as Locale;
  const { user } = useAuth();
  const { companyId, setCompanyId } = useCompany();
  const mem = user?.memberships ?? [];
  const cur = mem.find((m) => m.company_id === companyId) ?? mem[0];
  if (!cur) return null;
  const name = pick(cur.name, locale);
  const body = (
    <>
      <span className="avatar" style={{ ["--h" as string]: hueOf(name) }} aria-hidden="true">{initialsOf(name)}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</b>
        <small className="muted">{t("workspace")}</small>
      </span>
      {mem.length > 1 ? <Icon name="chevron-down" size={16} /> : null}
    </>
  );
  const style = { display: "flex", alignItems: "center", gap: 10, width: "100%", margin: "0 0 8px", padding: 10, border: "1px solid var(--line)", borderRadius: "var(--r-md)", background: "var(--surface)", textAlign: "start" as const };
  if (mem.length < 2) return <div className="cd" style={style} data-testid="company-switcher">{body}</div>;
  return (
    <div className="cd" data-testid="company-switcher">
      <Menu
        label={t("switchCompany")}
        items={mem.map((m) => ({ id: m.company_id, label: pick(m.name, locale), icon: m.company_id === cur.company_id ? "check" : "building", onSelect: () => setCompanyId(m.company_id) }))}
        trigger={(p) => (
          <button type="button" {...p} style={{ ...style, cursor: "pointer" }}>
            {body}
          </button>
        )}
      />
    </div>
  );
}
