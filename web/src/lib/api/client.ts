import { ApiError, parseErrorBody } from "./errors";
import { tokenStore } from "@/lib/auth/token-store";

export type ApiMode = "mock" | "live";

export function apiMode(): ApiMode {
  return process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";
}
export const MOCK_BASE = "/api/mock/v1";
export function apiBase(): string {
  if (apiMode() === "mock") return MOCK_BASE;
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8300/api/v1").replace(/\/$/, "");
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** FormData bodies are sent as multipart. */
  form?: FormData;
  signal?: AbortSignal;
  /** Do not send the bearer token or try to refresh (public endpoints, login). */
  anonymous?: boolean;
  locale?: "en" | "ar";
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const base = apiBase();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const qs = sp.toString();
  return qs ? `${url}?${qs}` : url;
}

/** Single-flight refresh: concurrent 401s share one refresh call. */
let refreshing: Promise<string | null> | null = null;
export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
        if (!res.ok) {
          tokenStore.clear();
          return null;
        }
        const data = (await res.json()) as { access: string; expires_in: number };
        tokenStore.set(data.access, data.expires_in);
        return data.access;
      } catch {
        return null;
      } finally {
        // release on next tick so awaiting callers all get the same promise
        setTimeout(() => {
          refreshing = null;
        }, 0);
      }
    })();
  }
  return refreshing;
}

/** A refresh that is already running (the session bootstrap on page load must not race it: refresh tokens rotate, a second use is refused and signs the user out). */
export function pendingRefresh(): Promise<string | null> | null {
  return refreshing;
}
/** Registers the session bootstrap as the running refresh so API calls made meanwhile wait for it instead of refreshing a second time. */
export function adoptRefresh(p: Promise<string | null>): void {
  refreshing = p;
  void p.finally(() => {
    setTimeout(() => {
      if (refreshing === p) refreshing = null;
    }, 0);
  });
}

/** Company the user acts as (X-Company-Id). Only sent inside the company app; the personal app acts as the individual profile. */
let actingCompany: string | null = null;
export function setActingCompany(id: string | null): void {
  actingCompany = id;
}
export function actingCompanyHeader(): string | null {
  return actingHeader();
}
function actingHeader(): string | null {
  if (!actingCompany || typeof window === "undefined") return null;
  return window.location.pathname.startsWith("/company") ? actingCompany : null;
}

function currentLocale(): string {
  if (typeof document === "undefined") return "en";
  return document.documentElement.lang === "ar" ? "ar" : "en";
}

async function send(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json", "Accept-Language": opts.locale ?? currentLocale() };
  if (token) headers.Authorization = `Bearer ${token}`;
  const company = actingHeader();
  if (company && !opts.anonymous) headers["X-Company-Id"] = company;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  try {
    return await fetch(buildUrl(path, opts.query), { method: opts.method ?? "GET", headers, body, signal: opts.signal, credentials: "same-origin" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "network_error", "Network error");
  }
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  let token = opts.anonymous ? null : tokenStore.get();
  if (!opts.anonymous && !token && tokenStore.hasSession()) token = await refreshAccessToken();
  let res = await send(path, opts, token);
  if (res.status === 401 && !opts.anonymous) {
    const fresh = await refreshAccessToken();
    if (fresh) res = await send(path, opts, fresh);
  }
  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = parseErrorBody(res.status, data);
    if (res.status === 401) tokenStore.clear();
    throw err;
  }
  return data as T;
}

export { buildUrl };
