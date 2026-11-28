/**
 * Signed, httpOnly "session hint" cookie read by middleware.ts (edge runtime, Web Crypto only).
 * It carries the user's roles and an expiry so middleware can route by role WITHOUT calling the API.
 * It is a UX gate only: the API still authorises every request. Forging it gains nothing but a visible shell.
 */
import { isRole, type Role } from "@/config/roles";

export const SESSION_COOKIE = "pq_session";
export const REFRESH_COOKIE = "pq_rt";
/** Non-sensitive flag readable by JS: "a refresh cookie probably exists", so signed-out visitors make no pointless session call. */
export const HINT_COOKIE = "pq_hs";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

interface Payload {
  r: Role[];
  e: number;
}

const enc = new TextEncoder();
function secret(): string {
  return process.env.SESSION_SECRET || "dev-only-insecure-secret";
}
function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(roles: readonly Role[], maxAgeSeconds = SESSION_MAX_AGE): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ r: [...roles], e: Date.now() + maxAgeSeconds * 1000 } satisfies Payload)));
  const sig = b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(payload)));
  return `${payload}.${sig}`;
}

export async function readSession(value: string | undefined | null): Promise<{ roles: Role[] } | null> {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  try {
    const okSig = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig) as BufferSource, enc.encode(payload));
    if (!okSig) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as Partial<Payload>;
    if (typeof data.e !== "number" || data.e < Date.now() || !Array.isArray(data.r)) return null;
    return { roles: data.r.filter(isRole) };
  } catch {
    return null;
  }
}
