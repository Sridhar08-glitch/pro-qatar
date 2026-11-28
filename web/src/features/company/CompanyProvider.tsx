"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { api } from "@/lib/api";
import { setActingCompany } from "@/lib/api/client";
import type { Localized } from "@/lib/i18n/config";

/** Wire role names inside a company (API_CONTRACT section 2). */
export type CompanyRole = "owner" | "admin" | "hr" | "manager" | "finance" | "employee";
export interface Membership {
  company: { id: number; name: string; name_ar?: string };
  role: CompanyRole;
  employee_id: number | null;
}
/** GET /auth/me/ answered while acting as a company: `context.permissions` is the permission list of the acting membership. */
export interface MeResponse {
  id: number;
  email: string;
  full_name: string;
  full_name_ar?: string;
  memberships: Membership[];
  individual: { id: number; name: string } | null;
  is_demo?: boolean;
  context: { company_id: number | null; role: CompanyRole; permissions: string[] };
}
export type Permission =
  | "billing.pay" | "billing.view" | "company.edit" | "company.view" | "data.delete" | "data.export" | "documents.delete" | "documents.upload" | "documents.view"
  | "employees.manage" | "employees.view" | "employees.view_self" | "messages.send" | "notifications.manage" | "reports.view" | "requests.approve" | "requests.create"
  | "requests.rate" | "requests.view" | "signatures.sign" | "signatures.view" | "team.manage" | "team.view" | "updates.view" | "wallet.topup";

interface Ctx {
  /** Acting company id (sent as X-Company-Id inside /company/*). */
  companyId: string | null;
  setCompanyId: (id: string) => void;
  memberships: Membership[];
  role: CompanyRole | null;
  /** True when the acting membership holds the permission (the API enforces it again). */
  can: (p: Permission) => boolean;
  permissions: string[];
  me: MeResponse | null;
  ready: boolean;
  companyName: Localized;
}
const C = createContext<Ctx | null>(null);
const KEY = "pq-company-id";

export function useCompany(): Ctx {
  const v = useContext(C);
  if (!v) throw new Error("useCompany outside CompanyProvider");
  return v;
}
/** Shortcut: `const can = useCan(); can("employees.manage")`. */
export function useCan(): (p: Permission) => boolean {
  return useCompany().can;
}

/** Holds the acting company (company switcher), its role and permissions. Wrap the whole company area. */
export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const mem = user?.memberships ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    try {
      setChosen(window.localStorage.getItem(KEY));
    } catch {
      /* storage blocked: first company */
    }
  }, []);
  const companyId = (chosen && mem.some((m) => m.company_id === chosen) ? chosen : mem[0]?.company_id) ?? null;
  // set during render so that the first query of any child already carries X-Company-Id
  setActingCompany(companyId);
  const setCompanyId = useCallback(
    (id: string) => {
      try {
        window.localStorage.setItem(KEY, id);
      } catch {
        /* ignore */
      }
      setActingCompany(id);
      setChosen(id);
      qc.removeQueries();
      void qc.invalidateQueries();
    },
    [qc],
  );
  const meQ = useQuery({ queryKey: ["company", companyId, "me"], queryFn: ({ signal }) => api<MeResponse>("/auth/me/", { signal }), enabled: !!companyId, staleTime: 60_000 });
  const permissions = meQ.data?.context.permissions ?? [];
  const value = useMemo<Ctx>(() => {
    const m = mem.find((x) => x.company_id === companyId);
    return {
      companyId,
      setCompanyId,
      memberships: (meQ.data?.memberships ?? []).length ? meQ.data!.memberships : [],
      role: meQ.data?.context.role ?? null,
      can: (p) => permissions.includes(p),
      permissions,
      me: meQ.data ?? null,
      ready: meQ.isSuccess,
      companyName: m?.name ?? { en: "", ar: "" },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, meQ.data, meQ.isSuccess, setCompanyId, mem.length]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
