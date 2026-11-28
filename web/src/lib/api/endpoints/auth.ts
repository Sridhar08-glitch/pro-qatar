import { adoptRefresh, api, pendingRefresh } from "../client";
import { mapRole, mapUser } from "../mappers";
import type { AuthUser, EmployeeLinkInfo, InvitationInfo, LoginRequest, LoginResponse, OtpChallenge, RegisterCompanyRequest, RegisterIndividualRequest } from "../types";
import { tokenStore } from "@/lib/auth/token-store";

type WireUser = Omit<AuthUser, "roles"> & { roles: string[] };
type WireLogin = Omit<LoginResponse, "user"> & { user: WireUser };

async function same<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const { parseErrorBody } = await import("../errors");
    throw parseErrorBody(res.status, data);
  }
  return data as T;
}

/** Sign in through the Next proxy (sets the httpOnly refresh cookie). Returns an OTP challenge when a second step is required. */
export async function login(input: LoginRequest): Promise<LoginResponse | OtpChallenge> {
  const data = await same<WireLogin | OtpChallenge>("/api/auth/login", input);
  if ("otp_required" in data) return data;
  tokenStore.set(data.access, data.expires_in);
  return { ...data, user: mapUser(data.user) };
}

export async function verifyOtp(challenge: string, code: string): Promise<LoginResponse> {
  const data = await same<WireLogin>("/api/auth/otp", { challenge, code });
  tokenStore.set(data.access, data.expires_in);
  return { ...data, user: mapUser(data.user) };
}

export async function requestOtp(identifier: string, channel: "email" | "sms" | "whatsapp"): Promise<OtpChallenge> {
  return same<OtpChallenge>("/api/auth/otp/request", { identifier, channel });
}

export async function logout(everywhere = false): Promise<void> {
  try {
    await same<unknown>("/api/auth/logout", { everywhere });
  } finally {
    tokenStore.clear();
  }
}

/** Restores the session on page load: refresh cookie -> access token + user. Returns null when signed out. */
export async function restoreSession(): Promise<AuthUser | null> {
  // no hint cookie: signed out, skip the request (keeps the console clean for visitors)
  if (typeof document !== "undefined" && !document.cookie.split("; ").some((c) => c.startsWith("pq_hs=")) && !tokenStore.hasSession()) return null;
  // an API call may already be refreshing (children's effects run first): wait for it, never use the same refresh token twice
  const running = pendingRefresh();
  if (running) await running.catch(() => null);
  let done: (v: string | null) => void = () => undefined;
  adoptRefresh(new Promise<string | null>((r) => (done = r)));
  try {
    const res = await fetch("/api/auth/session", { method: "POST", credentials: "same-origin" });
    if (!res.ok) {
      tokenStore.markSession(false);
      done(null);
      return null;
    }
    const data = (await res.json()) as WireLogin;
    tokenStore.set(data.access, data.expires_in);
    done(data.access);
    return mapUser(data.user);
  } catch (e) {
    done(null);
    throw e;
  }
}

export async function me(): Promise<AuthUser> {
  return mapUser(await api<WireUser>("/auth/me/"));
}

/** Sign-up signs the user in on the API; the app asks them to sign in (the proxy sets the cookies at login). */
export function registerIndividual(input: RegisterIndividualRequest): Promise<{ user: { id: number } }> {
  return api("/auth/register/individual/", { method: "POST", body: input, anonymous: true });
}
export function registerCompany(input: RegisterCompanyRequest): Promise<{ user: { id: number }; company: { id: number; name: string } }> {
  return api("/auth/register/company/", { method: "POST", body: input, anonymous: true });
}
/** Password reset is challenge + code: forgot returns { challenge }, reset needs { challenge, code, new_password }. */
export function forgotPassword(identifier: string): Promise<{ challenge: string }> {
  return api("/auth/password/forgot/", { method: "POST", body: { identifier }, anonymous: true });
}
export function resetPassword(input: { challenge: string; code: string; new_password: string }): Promise<unknown> {
  return api("/auth/password/reset/", { method: "POST", body: input, anonymous: true });
}
/** Backend: GET /auth/invitations/lookup/?token= -> { company, email, role, has_account } (400 invalid_invitation when unknown or expired). */
export async function getInvitation(token: string): Promise<InvitationInfo> {
  const w = await api<{ company: string; email: string; role: string; has_account?: boolean }>("/auth/invitations/lookup/", { query: { token }, anonymous: true });
  const role = mapRole(w.role) ?? "company_hr";
  return { token, email: w.email, company: { en: w.company, ar: w.company }, role, invited_by: "", expired: false };
}
export function acceptInvitation(input: { token: string; full_name: string; password: string }): Promise<unknown> {
  return api("/auth/invitations/accept/", { method: "POST", body: input, anonymous: true });
}
export function getEmployeeLink(token: string): Promise<EmployeeLinkInfo> {
  return api(`/self-service/${encodeURIComponent(token)}/`, { anonymous: true });
}
