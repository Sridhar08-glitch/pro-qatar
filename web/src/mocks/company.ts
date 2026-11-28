/**
 * Mock API for the COMPANY dashboard (acting as a company member). Answers from a snapshot of the real seeded backend
 * (scripts/export-company-snapshot.mjs -> data/company.json), with in-memory mutations, so shapes equal the live API.
 * Each part lives in its own file (company-core / -people / -money / -inbox) and returns null for paths it does not own.
 */
import type { MockRequest, MockResponse } from "./backend";
import snapshot from "./data/company.json";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const snap = snapshot as any;
export interface MockMember {
  id: number;
  email: string;
  full_name: string;
  memberships: { company: { id: number; name: string; name_ar: string }; role: string; employee_id: number | null }[];
}
export type CompanyHandler = (req: MockRequest, path: string, me: MockMember) => Promise<MockResponse | null> | MockResponse | null;
export const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
export const fail = (status: number, code: string, message: string, fields?: Record<string, string[]>): MockResponse => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
export const pageOf = <T,>(rows: T[]) => ({ count: rows.length, next: null, previous: null, results: rows });
export const clone = <T,>(v: T): T => structuredClone(v);

/** The snapshot was exported before the e-signature permissions existed: add them by role like the backend does (owner/admin sign, hr/manager view). */
function withSignaturePermissions(list: string[] | undefined, role: string | undefined): string[] {
  const base = list ?? [];
  const extra = role === "owner" || role === "admin" ? ["signatures.view", "signatures.sign"] : role === "hr" || role === "manager" ? ["signatures.view"] : [];
  return [...new Set([...base, ...extra])];
}

// parts are imported lazily: they import `snap` and helpers from this file, so a static import would be circular
async function parts(): Promise<CompanyHandler[]> {
  const [core, people, money, inbox, trust] = await Promise.all([import("./company-core"), import("./company-people"), import("./company-money"), import("./company-inbox"), import("./company-trust")]);
  return [core.handle, people.handle, money.handle, inbox.handle, trust.handle];
}

/** Returns null when the request is not a company-side one (the caller continues with the generic mock routes). */
export async function handleCompanyMock(req: MockRequest, me: MockMember | null): Promise<MockResponse | null> {
  if (!me || me.memberships.length === 0) return null;
  const path = req.path.replace(/\/+$/, "") || "/";
  if (req.method === "GET" && path === "/auth/me") {
    return ok({ ...snap.me, id: me.id, email: me.email, full_name: me.full_name, memberships: me.memberships, context: { ...snap.me.context, company_id: me.memberships[0]?.company.id ?? null, permissions: withSignaturePermissions(snap.me.context.permissions, me.memberships[0]?.role) } });
  }
  for (const h of await parts()) {
    const r = await h(req, path, me);
    if (r) return r;
  }
  return null;
}
