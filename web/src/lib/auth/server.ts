import "server-only";
import { handleMock } from "@/mocks/backend";
import { apiMode } from "@/lib/api/client";
import { fromLiveUser, isLiveUser, type LiveUser } from "@/lib/api/live-adapter";
import type { AuthUser } from "@/lib/api/types";

export function mockAllowed(): boolean {
  if (apiMode() !== "mock") return false;
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_IN_PRODUCTION === "1";
}

export interface BackendResult<T = unknown> {
  status: number;
  body: T;
}

/** Server-side call to the API used by the auth proxy routes: mock layer in dev/test, the Django API in live mode. */
export async function backend<T = unknown>(method: string, path: string, json?: unknown, token?: string | null): Promise<BackendResult<T>> {
  if (apiMode() === "mock") {
    if (!mockAllowed()) return { status: 503, body: { error: { code: "mock_disabled", message: "The mock API is disabled in production builds." } } as T };
    const res = await handleMock({ method, path, query: new URLSearchParams(), token: token ?? null, json });
    return { status: res.status, body: res.body as T };
  }
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8300/api/v1").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: json === undefined ? undefined : JSON.stringify(json),
      cache: "no-store",
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  } catch {
    return { status: 502, body: { error: { code: "backend_unreachable", message: "The service is not reachable. Try again shortly." } } as T };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Auth operations (contract section 3). The mock layer serves the same paths and shapes, so there is no mode branching here.
const ACCESS_SECONDS = 25 * 60; // the API access token lives 30 minutes: refresh a little earlier.

export interface Tokens {
  access: string;
  refresh: string;
  expires_in: number;
  user: AuthUser & { roles: string[] };
}
export type LoginOutcome = { status: number; body: unknown; tokens?: Tokens };

/** The login payload carries the plain user; memberships and the individual profile (the roles) only come from /auth/me/, so fetch it. */
async function toTokens(raw: Record<string, unknown>): Promise<Tokens | null> {
  const access = raw.access;
  const refresh = raw.refresh;
  if (typeof access !== "string" || typeof refresh !== "string") return null;
  let u = raw.user;
  if (isLiveUser(u) && !("memberships" in u && "individual" in u)) {
    const me = await backend<unknown>("GET", "/auth/me/", undefined, access);
    if (me.status === 200 && isLiveUser(me.body)) u = me.body;
  }
  const user = isLiveUser(u) ? fromLiveUser(u as LiveUser) : (u as Tokens["user"]);
  return { access, refresh, expires_in: ACCESS_SECONDS, user };
}
const BAD_GATEWAY = { status: 502, body: { error: { code: "bad_gateway", message: "Unexpected sign-in response." } } };

export async function authLogin(input: unknown): Promise<LoginOutcome> {
  const r = await backend<Record<string, unknown>>("POST", "/auth/login/", input);
  if (r.status !== 200) return { status: r.status, body: r.body };
  if (r.body.mfa_required === true) return { status: 200, body: { otp_required: true, channel: "email", challenge: r.body.challenge, methods: r.body.methods } };
  const tokens = await toTokens(r.body);
  return tokens ? { status: 200, body: {}, tokens } : BAD_GATEWAY;
}

export async function authVerifyOtp(input: { challenge?: string; code?: string }): Promise<LoginOutcome> {
  const r = await backend<Record<string, unknown>>("POST", "/auth/login/verify/", { challenge: input.challenge, code: input.code, method: "otp" });
  if (r.status !== 200) return { status: r.status, body: r.body };
  const tokens = await toTokens(r.body);
  return tokens ? { status: 200, body: {}, tokens } : BAD_GATEWAY;
}

export function authRequestOtp(input: unknown) {
  return backend("POST", "/auth/login/otp/request/", input);
}

export async function authRefresh(refresh: string): Promise<BackendResult<{ access?: string; refresh?: string; expires_in?: number }>> {
  const r = await backend<{ access?: string; refresh?: string; expires_in?: number }>("POST", "/auth/token/refresh/", { refresh });
  if (r.status === 200) r.body.expires_in = ACCESS_SECONDS;
  return r;
}

export async function authMe(access: string): Promise<BackendResult<unknown>> {
  const r = await backend<unknown>("GET", "/auth/me/", undefined, access);
  if (r.status === 200 && isLiveUser(r.body)) return { status: 200, body: fromLiveUser(r.body) };
  return r;
}

/** Blacklists the refresh token (needs a valid access token) and, for "everywhere", revokes every other session. */
export async function authLogout(refresh: string, everywhere: boolean): Promise<void> {
  const t = await authRefresh(refresh);
  const access = t.body.access;
  if (!access) return;
  if (everywhere) {
    const list = await backend<{ id: string; current?: boolean }[] | { results: { id: string; current?: boolean }[] }>("GET", "/auth/sessions/", undefined, access);
    const sessions = Array.isArray(list.body) ? list.body : (list.body?.results ?? []);
    for (const s of sessions.filter((x) => !x.current)) await backend("DELETE", `/auth/sessions/${encodeURIComponent(s.id)}/`, undefined, access);
  }
  await backend("POST", "/auth/logout/", { refresh: t.body.refresh ?? refresh }, access);
}
