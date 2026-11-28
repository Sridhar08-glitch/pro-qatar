import "server-only";
import type { NextResponse } from "next/server";
import { mapUser } from "@/lib/api/mappers";
import type { AuthUser } from "@/lib/api/types";
import { HINT_COOKIE, REFRESH_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "./session-cookie";

const secure = process.env.NODE_ENV === "production";

type WireUser = Omit<AuthUser, "roles"> & { roles: string[] };
export interface LoginBody {
  access: string;
  refresh: string;
  expires_in: number;
  user: WireUser;
}

/** Stores the refresh token httpOnly (path-scoped to /api/auth) and the signed role hint; returns only the access token to JS. */
export async function startSession(res: NextResponse, body: LoginBody): Promise<void> {
  const user = mapUser(body.user);
  res.cookies.set(REFRESH_COOKIE, body.refresh, { httpOnly: true, secure, sameSite: "lax", path: "/api/auth", maxAge: SESSION_MAX_AGE });
  res.cookies.set(HINT_COOKIE, "1", { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
  res.cookies.set(SESSION_COOKIE, await signSession(user.roles), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
}
export function endSession(res: NextResponse): void {
  res.cookies.set(REFRESH_COOKIE, "", { httpOnly: true, secure, sameSite: "lax", path: "/api/auth", maxAge: 0 });
  res.cookies.set(HINT_COOKIE, "", { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: 0 });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
}
export function publicLogin(body: LoginBody) {
  return { access: body.access, expires_in: body.expires_in, user: body.user };
}
