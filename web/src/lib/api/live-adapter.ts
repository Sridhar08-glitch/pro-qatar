/**
 * Adapter from the Django API's account payloads to the app's AuthUser (wire role names, memberships, kind/staff_role).
 * Source of truth today: backend/accounts (rbac.py, views.py _me_payload). Update here when API_CONTRACT.md differs.
 */
import type { Role } from "@/config/roles";
import type { AuthUser } from "./types";

export interface LiveUser {
  id: number | string;
  email: string;
  phone: string;
  full_name: string;
  full_name_ar?: string;
  language?: string;
  kind: "client" | "staff" | string;
  staff_role?: string;
  email_verified?: boolean;
  phone_verified?: boolean;
  memberships?: { company: { id: number | string; name: string; name_ar?: string }; role: string; employee_id?: number | null }[];
  individual?: { id: number | string; name: string } | null;
  is_demo?: boolean;
  context?: { company_id: number | null; role: string; permissions: string[] };
}

const CLIENT: Record<string, Role> = { owner: "company_owner", admin: "company_admin", hr: "company_hr", manager: "company_manager", finance: "company_finance", employee: "employee" };
const STAFF: Record<string, Role> = { officer: "staff_officer", senior_officer: "staff_senior_officer", manager: "staff_manager", finance: "staff_finance", admin: "staff_admin" };

export function isLiveUser(v: unknown): v is LiveUser {
  return typeof v === "object" && v !== null && "full_name" in v && "kind" in v;
}

export function liveRoles(u: LiveUser): Role[] {
  const roles = new Set<Role>();
  if (u.kind === "staff" && u.staff_role && STAFF[u.staff_role]) roles.add(STAFF[u.staff_role] as Role);
  for (const m of u.memberships ?? []) if (CLIENT[m.role]) roles.add(CLIENT[m.role] as Role);
  if (u.individual) roles.add("individual");
  return [...roles];
}

export function fromLiveUser(u: LiveUser): AuthUser {
  const first = u.memberships?.[0];
  return {
    id: String(u.id),
    name: u.full_name,
    name_ar: u.full_name_ar || undefined,
    email: u.email,
    phone: u.phone,
    roles: liveRoles(u),
    language: u.language === "ar" ? "ar" : "en",
    is_demo: !!u.is_demo,
    memberships: (u.memberships ?? []).flatMap((m) => (CLIENT[m.role] ? [{ company_id: String(m.company.id), name: { en: m.company.name, ar: m.company.name_ar || m.company.name }, role: CLIENT[m.role] as Role }] : [])),
    email_verified: !!u.email_verified,
    phone_verified: !!u.phone_verified,
    company: first ? { id: String(first.company.id), name: { en: first.company.name, ar: first.company.name_ar || first.company.name }, plan: "", approval_threshold_minor: 200_000 } : null,
  };
}
