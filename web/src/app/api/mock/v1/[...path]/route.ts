import { NextResponse } from "next/server";
import { handleMock } from "@/mocks/backend";
import { mockAllowed } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

async function serve(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (!mockAllowed()) return NextResponse.json({ error: { code: "mock_disabled", message: "Not found." } }, { status: 404 });
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const auth = req.headers.get("authorization");
  const type = req.headers.get("content-type") ?? "";
  const form = type.startsWith("multipart/") ? await req.formData() : undefined;
  const json = !form && ["POST", "PUT", "PATCH"].includes(req.method) ? ((await req.json().catch(() => undefined)) as unknown) : undefined;
  const res = await handleMock({ method: req.method, path: `/${path.join("/")}`, query: url.searchParams, token: auth?.startsWith("Bearer ") ? auth.slice(7) : null, json, form });
  return res.body === undefined ? new NextResponse(null, { status: res.status }) : NextResponse.json(res.body, { status: res.status });
}
export { serve as GET, serve as POST, serve as PUT, serve as PATCH, serve as DELETE };
