"use client";
import "@/features/company/company-base.css";
import "@/features/company/company.css";
import "@/features/company/company-extra.css";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RequireRole } from "@/components/auth/RequireRole";
import { DashboardShell } from "@/components/shell/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import type { Command } from "@/components/ui/CommandPalette";
import { COMPANY_ROLES } from "@/config/roles";
import { CompanyProvider, useCompany } from "@/features/company/CompanyProvider";
import { CompanySwitcher } from "@/features/company/CompanySwitcher";
import { useCompanySearch } from "@/features/company/core/useCompanySearch";

function typing(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  const tag = e.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.isContentEditable;
}

function Inner({ children }: { children: React.ReactNode }) {
  const { companyId, companyName } = useCompany();
  const search = useCompanySearch();
  const t = useTranslations("routes");
  const tShort = useTranslations("company.shortcuts");
  const router = useRouter();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
      if (e.key === "n" || e.key === "N") { e.preventDefault(); router.push("/company/requests/new"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const shortcutCommands = useMemo<Command[]>(() => [
    { id: "new-request", label: tShort("newRequest"), group: tShort("shortcutsGroup"), icon: "plus", hint: "N", run: () => router.push("/company/requests/new") },
    { id: "shortcuts", label: tShort("title"), group: tShort("shortcutsGroup"), icon: "sparkle", hint: "?", run: () => setHelp(true) },
  ], [tShort, router]);

  const extra = useMemo<Command[]>(() => [...search, ...shortcutCommands], [search, shortcutCommands]);

  return (
    <DashboardShell area="company" brand={undefined} sidebarTop={<CompanySwitcher />} extraCommands={extra} toolsStart={<span className="cd"><Link className="btn primary sm" href="/company/requests/new">{t("company.requestsNew")}</Link></span>}>
      <div className="cd" key={companyId ?? "none"} data-company={companyName.en}>
        {children}
      </div>
      <Dialog open={help} onClose={() => setHelp(false)} title={tShort("title")} description={tShort("sub")} footer={<Button variant="soft" onClick={() => setHelp(false)}>{tShort("close")}</Button>}>
        <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "8px 16px", fontSize: 13.5, margin: 0 }}>
          <dt><kbd style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "2px 7px", border: "1px solid var(--line-strong)", borderBottomWidth: 2, borderRadius: 6, background: "var(--surface-2)" }}>Ctrl</kbd> + <kbd style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "2px 7px", border: "1px solid var(--line-strong)", borderBottomWidth: 2, borderRadius: 6, background: "var(--surface-2)" }}>K</kbd></dt>
          <dd>{tShort("palette")}</dd>
          <dt><kbd style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "2px 7px", border: "1px solid var(--line-strong)", borderBottomWidth: 2, borderRadius: 6, background: "var(--surface-2)" }}>N</kbd></dt>
          <dd>{tShort("newRequest")}</dd>
          <dt><kbd style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "2px 7px", border: "1px solid var(--line-strong)", borderBottomWidth: 2, borderRadius: 6, background: "var(--surface-2)" }}>?</kbd></dt>
          <dd>{tShort("title")}</dd>
        </dl>
      </Dialog>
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
