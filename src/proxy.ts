import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

export async function proxy(request: NextRequest) {
  // No passcode configured: the app is deliberately open.
  if (!process.env.APP_PASSCODE) {
    if (request.nextUrl.pathname === "/login") return NextResponse.redirect(new URL("/log", request.url));
    return NextResponse.next();
  }
  const secret = process.env.SESSION_SECRET || process.env.APP_PASSCODE;
  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, secret);
  if (ok) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
