import { NextResponse, type NextRequest } from "next/server";
import {
  UNSUBSCRIBE_HANDOFF_COOKIE,
  UNSUBSCRIBE_HANDOFF_MAX_AGE_S,
  splitUnsubscribeQuery,
} from "@/lib/subscribe/unsubscribe-handoff";

export function proxy(request: NextRequest) {
  const split = splitUnsubscribeQuery(request.nextUrl.searchParams);
  if (!split) return NextResponse.next();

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

export const config = { matcher: ["/unsubscribe"] };
