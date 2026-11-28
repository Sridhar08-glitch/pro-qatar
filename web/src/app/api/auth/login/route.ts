import { NextResponse } from "next/server";
import { authLogin } from "@/lib/auth/server";
import { publicLogin, startSession } from "@/lib/auth/cookies";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input: unknown = await req.json().catch(() => ({}));
  const r = await authLogin(input);
  if (!r.tokens) return NextResponse.json(r.body, { status: r.status });
  const res = NextResponse.json(publicLogin(r.tokens));
  await startSession(res, r.tokens);
  return res;
}
