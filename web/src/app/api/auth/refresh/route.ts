import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authRefresh } from "@/lib/auth/server";
import { endSession } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/session-cookie";

export const dynamic = "force-dynamic";

export async function POST() {
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) return NextResponse.json({ error: { code: "no_session", message: "Signed out." } }, { status: 401 });
  const r = await authRefresh(refresh);
  if (r.status !== 200 || !r.body.access) {
    const res = NextResponse.json(r.body, { status: 401 });
    endSession(res);
    return res;
  }
  const res = NextResponse.json({ access: r.body.access, expires_in: r.body.expires_in });
  if (r.body.refresh) res.cookies.set(REFRESH_COOKIE, r.body.refresh, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
