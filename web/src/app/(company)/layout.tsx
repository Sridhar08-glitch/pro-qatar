"use client";
import "@/features/company/company-base.css";
import "@/features/company/company.css";
import "@/features/company/company-extra.css";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/shell/DashboardShell";
import { COMPANY_ROLES } from "@/config/roles";
import { CompanyProvider, useCompany } from "@/features/company/CompanyProvider";
import { CompanySwitcher } from "@/features/company/CompanySwitcher";
import { useCompanySearch } from "@/features/company/core/useCompanySearch";

function Inner({ children }: { children: React.ReactNode }) {
  const { companyId, companyName } = useCompany();
  const extra = useCompanySearch();
  const t = useTranslations("routes");
  return (
    <DashboardShell area="company" brand={undefined} sidebarTop={<CompanySwitcher />} extraCommands={extra} toolsStart={<span className="cd"><Link className="btn primary sm" href="/company/requests/new">{t("company.requestsNew")}</Link></span>}>
      <div className="cd" key={companyId ?? "none"} data-company={companyName.en}>
        {children}
      </div>
    </DashboardShell>
  );
}

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={COMPANY_ROLES}>
      <CompanyProvider>
        <Inner>{children}</Inner>
      </CompanyProvider>
    </RequireRole>
  );
}
