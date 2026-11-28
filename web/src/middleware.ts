import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/guard";
import { readSession, SESSION_COOKIE } from "@/lib/auth/session-cookie";

export async function middleware(req: NextRequest) {
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const decision = decideAccess(req.nextUrl.pathname, session?.roles ?? null);
  if (decision.action === "redirect") {
    const url = req.nextUrl.clone();
    const [path, query] = decision.to.split("?");
    url.pathname = path ?? "/login";
    url.search = query ? `?${query}` : "";
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/company/:path*", "/me/:path*", "/staff/:path*", "/login", "/register/:path*", "/forgot-password", "/reset-password", "/accept-invite", "/employee-link/:path*"],
};
