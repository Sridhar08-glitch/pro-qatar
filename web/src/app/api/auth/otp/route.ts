import { NextResponse } from "next/server";
import { authVerifyOtp } from "@/lib/auth/server";
import { publicLogin, startSession } from "@/lib/auth/cookies";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = (await req.json().catch(() => ({}))) as { challenge?: string; code?: string };
  const r = await authVerifyOtp(input);
  if (!r.tokens) return NextResponse.json(r.body, { status: r.status });
  const res = NextResponse.json(publicLogin(r.tokens));
  await startSession(res, r.tokens);
  return res;
}
