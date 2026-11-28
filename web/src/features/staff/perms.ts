import type { Role } from "@/config/roles";

/** Mirror of the backend role matrix (GET /auth/roles/ `staff:*`). The API stays authoritative; this only decides what the UI offers. */
export type StaffPerm =
  | "work" | "review" | "assign" | "bulk" | "escalate" | "remind" | "verify" | "upsell" | "workload" | "catalogue" | "updates" | "waive"
  | "partners" | "audit" | "billing" | "ledger" | "integrations" | "users" | "business" | "demo" | "reports";

const OFFICER: StaffPerm[] = ["work", "review"];
const SENIOR: StaffPerm[] = [...OFFICER, "assign", "bulk", "escalate", "remind", "verify", "upsell", "workload"];
const MANAGER: StaffPerm[] = [...SENIOR, "catalogue", "updates", "waive", "partners", "audit", "billing", "reports"];
const FINANCE: StaffPerm[] = ["billing", "ledger", "integrations", "reports"];
const ADMIN: StaffPerm[] = [...MANAGER, "ledger", "integrations", "users", "business", "demo"];

const BY_ROLE: Partial<Record<Role, StaffPerm[]>> = {
  staff_officer: OFFICER, staff_senior_officer: SENIOR, staff_manager: MANAGER, staff_finance: FINANCE, staff_admin: ADMIN,
};
export function can(roles: readonly Role[], perm: StaffPerm): boolean {
  return roles.some((r) => BY_ROLE[r]?.includes(perm));
}
