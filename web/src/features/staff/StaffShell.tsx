"use client";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { RequireRole } from "@/components/auth/RequireRole";
import { useAuth } from "@/components/auth/AuthProvider";
import { DashboardShell } from "@/components/shell/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import type { Command } from "@/components/ui/CommandPalette";
import { SkeletonList } from "@/components/ui/Skeleton";
import { STAFF_ROLES } from "@/config/roles";
import { useSystemStatus } from "@/hooks/useSystem";
import * as A from "./api";
import { NewRequestProvider, useNewRequest } from "./NewRequest";
import { can } from "./perms";
import { css as s, useLoc } from "./kit";
import "./staff-shell.css";

/** Two-key shortcuts: "g" then a letter (G then G = Government updates), "?" for the cheat sheet. Ignored while typing in a field. */
const GO: Record<string, { path: string; key: string }> = {
  o: { path: "/staff/overview", key: "overview" }, q: { path: "/staff/work-queue", key: "queue" }, c: { path: "/staff/companies", key: "companies" }, r: { path: "/staff/expiry-radar", key: "radar" },
  g: { path: "/staff/updates", key: "updates" }, d: { path: "/staff/documents-review", key: "docs" }, l: { path: "/staff/fee-ledger", key: "ledger" }, s: { path: "/staff/services", key: "services" },
  t: { path: "/staff/team", key: "team" }, a: { path: "/staff/audit", key: "audit" }, i: { path: "/staff/settings/integrations", key: "integrations" },
};
function typing(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  const tag = e.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.isContentEditable;
}

function StaffChrome({ children }: { children: ReactNode }) {
  const t = useTranslations("staff.shortcuts");
  const tr = useTranslations("routes.staff");
  const router = useRouter();
  const qc = useQueryClient();
  const { roles } = useAuth();
  const { bi } = useLoc();
  const sys = useSystemStatus();
  const [help, setHelp] = useState(false);
  const newReq = useNewRequest();
  const pending = useRef<number | null>(null);
  const demo = !!sys.data?.demo_mode;
  A.setIncludeDemo(demo); // synchronous, so the first queries of the screens already carry include_demo
  const first = useRef(true);
  useEffect(() => {
    A.setIncludeDemo(demo);
    if (first.current) { first.current = false; return; }
    void qc.invalidateQueries({ queryKey: ["staff"] });
  }, [demo, qc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
      if (pending.current) {
        window.clearTimeout(pending.current);
        pending.current = null;
        const dest = GO[e.key.toLowerCase()];
        if (dest) { e.preventDefault(); router.push(dest.path); }
        return;
      }
      if (e.key === "n" || e.key === "N") { if (newReq.allowed) { e.preventDefault(); const m = /^\/staff\/companies\/(\d+)/.exec(window.location.pathname); newReq.open(m ? { company: m[1] } : undefined); } return; }
      if (e.key.toLowerCase() === "g") pending.current = window.setTimeout(() => { pending.current = null; }, 1200);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, newReq]);

  const canWork = can(roles, "work");
  const companies = useQuery({ queryKey: ["staff", "palette", "companies"], queryFn: ({ signal }) => A.listCompanies({ page_size: 100 }, signal), enabled: !sys.isLoading, staleTime: 120_000, retry: false });
  const requests = useQuery({ queryKey: ["staff", "palette", "requests"], queryFn: ({ signal }) => A.listRequests({ page_size: 100 }, signal), enabled: canWork && !sys.isLoading, staleTime: 120_000, retry: false });
  const extra = useMemo<Command[]>(() => [
    ...(companies.data?.results ?? []).map((c) => ({ id: `co-${c.id}`, label: bi(c.name), group: t("companies"), icon: "building" as const, run: () => router.push(`/staff/companies/${c.id}`) })),
    ...(requests.data?.results ?? []).map((r) => ({ id: `rq-${r.ref}`, label: `${r.ref} · ${bi(r.bundle?.name ?? r.service?.name)}`, group: t("requests"), keywords: r.owner.name, icon: "file" as const, run: () => router.push(`/staff/requests/${r.ref}`) })),
    ...Object.values(GO).filter((g) => g.key !== "integrations" || can(roles, "integrations")).map((g) => ({ id: `go-${g.key}`, label: t(`go_${g.key}` as "go_overview"), group: t("shortcutsGroup"), keywords: `go ${g.key}`, icon: "arrow" as const, hint: `G ${Object.entries(GO).find(([, v]) => v === g)?.[0]?.toUpperCase()}`, run: () => router.push(g.path) })),
    ...(newReq.allowed ? [{ id: "new-request", label: t("newRequest"), group: t("shortcutsGroup"), icon: "plus" as const, hint: "N", run: () => newReq.open() }] : []),
    ...(can(roles, "updates") ? [{ id: "new-update", label: tr("updatesNew"), group: t("shortcutsGroup"), icon: "plus" as const, run: () => router.push("/staff/updates/new") }] : []),
    { id: "shortcuts", label: t("title"), group: t("shortcutsGroup"), icon: "sparkle" as const, hint: "?", run: () => setHelp(true) },
  ], [companies.data, requests.data, bi, router, t, tr, roles, newReq]);

  return (
    <DashboardShell area="staff" extraCommands={extra}>
      {sys.isLoading ? <SkeletonList rows={4} label={t("loading")} /> : children}
      <Dialog open={help} onClose={() => setHelp(false)} title={t("title")} description={t("sub")} footer={<Button variant="soft" onClick={() => setHelp(false)}>{t("close")}</Button>}>
        <dl className={s.hintKeys}>
          <dt><kbd className={s.kbd}>Ctrl</kbd> + <kbd className={s.kbd}>K</kbd></dt><dd>{t("palette")}</dd>
          <dt><kbd className={s.kbd}>?</kbd></dt><dd>{t("title")}</dd>
          {newReq.allowed ? <><dt><kbd className={s.kbd}>N</kbd></dt><dd>{t("newRequest")}</dd></> : null}
          {Object.entries(GO).map(([k, v]) => (<Fragment key={k}><dt><kbd className={s.kbd}>G</kbd> {t("then")} <kbd className={s.kbd}>{k.toUpperCase()}</kbd></dt><dd>{t(`go_${v.key}` as "go_overview")}</dd></Fragment>))}
        </dl>
      </Dialog>
    </DashboardShell>
  );
}

export function StaffLayoutShell({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={STAFF_ROLES}>
      <NewRequestProvider>
        <StaffChrome>{children}</StaffChrome>
      </NewRequestProvider>
    </RequireRole>
  );
}
