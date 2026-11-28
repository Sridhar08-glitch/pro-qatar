/** Roles as the web app understands them. The API mapper (lib/api/mappers.ts) converts wire values to these. */
export const COMPANY_ROLES = ["company_owner", "company_admin", "company_hr", "company_manager", "company_finance"] as const;
export const STAFF_ROLES = ["staff_officer", "staff_senior_officer", "staff_manager", "staff_finance", "staff_admin"] as const;
export const OTHER_ROLES = ["individual", "employee"] as const;
export const ALL_ROLES = [...COMPANY_ROLES, ...STAFF_ROLES, ...OTHER_ROLES] as const;

export type Role = (typeof ALL_ROLES)[number];
export type Workspace = "company" | "personal" | "staff";

const COMPANY_SET: ReadonlySet<string> = new Set(COMPANY_ROLES);
const STAFF_SET: ReadonlySet<string> = new Set(STAFF_ROLES);

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ALL_ROLES as readonly string[]).includes(v);
}
export function workspaceOf(role: Role): Workspace {
  if (COMPANY_SET.has(role)) return "company";
  if (STAFF_SET.has(role)) return "staff";
  return "personal";
}
/** Workspaces a user can switch between, in a stable order. Employees (self-service) only see the personal view. */
export function workspacesOf(roles: readonly Role[]): Workspace[] {
  const set = new Set<Workspace>();
  for (const r of roles) set.add(workspaceOf(r));
  return (["company", "personal", "staff"] as const).filter((w) => set.has(w));
}
export const WORKSPACE_HOME: Record<Workspace, string> = {
  company: "/company/overview",
  personal: "/me/home",
  staff: "/staff/overview",
};

/** Where a signed-in user lands, by their roles. */
export function homeFor(roles: readonly Role[]): string {
  const first = workspacesOf(roles)[0];
  return first ? WORKSPACE_HOME[first] : "/login";
}
export function hasAnyRole(roles: readonly Role[], allowed: readonly Role[] | undefined): boolean {
  if (!allowed || allowed.length === 0) return true;
  return roles.some((r) => allowed.includes(r));
}
