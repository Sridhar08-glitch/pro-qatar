import { NextResponse } from "next/server";
import { authRequestOtp } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input: unknown = await req.json().catch(() => ({}));
  const r = await authRequestOtp(input);
  return NextResponse.json(r.body, { status: r.status });
}
