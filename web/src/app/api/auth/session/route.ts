import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authMe, authRefresh } from "@/lib/auth/server";
import { endSession } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/session-cookie";

export const dynamic = "force-dynamic";

/** Page-load bootstrap: refresh cookie -> new access token and the current user. */
export async function POST() {
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) return NextResponse.json({ error: { code: "no_session", message: "Signed out." } }, { status: 401 });
  const t = await authRefresh(refresh);
  if (t.status !== 200 || !t.body.access) {
    const res = NextResponse.json(t.body, { status: 401 });
    endSession(res);
    return res;
  }
  const me = await authMe(t.body.access);
  if (me.status !== 200) return NextResponse.json(me.body, { status: me.status });
  const res = NextResponse.json({ access: t.body.access, expires_in: t.body.expires_in, user: me.body });
  if (t.body.refresh) res.cookies.set(REFRESH_COOKIE, t.body.refresh, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
