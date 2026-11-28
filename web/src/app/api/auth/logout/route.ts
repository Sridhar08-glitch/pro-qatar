import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authLogout } from "@/lib/auth/server";
import { endSession } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/session-cookie";

export const dynamic = "force-dynamic";

/** Blacklists the refresh token at the API ("everywhere" revokes all sessions) and clears the cookies. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { everywhere?: boolean };
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (refresh) await authLogout(refresh, !!body.everywhere);
  const res = NextResponse.json({ ok: true });
  endSession(res);
  return res;
}
