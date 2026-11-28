import { isRole, type Role } from "@/config/roles";
import type { AuthUser, Page } from "./types";

/**
 * Wire to app mapping lives here so that a contract change touches one file.
 * Today the wire role names equal the app role names; when API_CONTRACT.md fixes them, edit ROLE_ALIASES.
 */
const ROLE_ALIASES: Record<string, Role> = {
  owner: "company_owner",
  admin: "company_admin",
  hr: "company_hr",
  manager: "company_manager",
  finance: "company_finance",
  officer: "staff_officer",
  senior_officer: "staff_senior_officer",
  staff_manager: "staff_manager",
  staff_finance: "staff_finance",
  staff_admin: "staff_admin",
};

export function mapRole(wire: string): Role | null {
  if (isRole(wire)) return wire;
  return ROLE_ALIASES[wire] ?? null;
}

export function mapUser(raw: Omit<AuthUser, "roles"> & { roles: string[] }): AuthUser {
  const roles = raw.roles.map(mapRole).filter((r): r is Role => r !== null);
  return { ...raw, roles };
}

/** Accepts either a paginated envelope or a bare array. */
export function results<T>(data: Page<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}
