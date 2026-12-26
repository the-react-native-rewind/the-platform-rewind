import { NextResponse, type NextRequest } from "next/server";
import {
  UNSUBSCRIBE_HANDOFF_COOKIE,
  UNSUBSCRIBE_HANDOFF_MAX_AGE_S,
  splitUnsubscribeQuery,
} from "@/lib/subscribe/unsubscribe-handoff";

/** Set on every request so the root layout knows the path, including 404s under /unsubscribe/. */
export const PATHNAME_HEADER = "x-prw-pathname";

function withPathname(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(PATHNAME_HEADER, request.nextUrl.pathname);
  const res = NextResponse.next({ request: { headers } });
  return res;
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname !== "/unsubscribe") return withPathname(request);

  const split = splitUnsubscribeQuery(request.nextUrl.searchParams);
  if (!split) return withPathname(request);

  const clean = request.nextUrl.clone();
  clean.search = split.rest;
  const response = NextResponse.redirect(clean, 303);
  response.cookies.set(UNSUBSCRIBE_HANDOFF_COOKIE, split.cookie, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/unsubscribe",
    maxAge: UNSUBSCRIBE_HANDOFF_MAX_AGE_S,
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
