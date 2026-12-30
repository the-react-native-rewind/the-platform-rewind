import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const LIVE_WWW = "www.theplatformrewind.com";
const LIVE_APEX = "theplatformrewind.com";

function hostnameOf(request: NextRequest): string {
  const host = request.headers.get("host") ?? request.nextUrl.hostname;
  return host.split(":")[0]?.trim().toLowerCase() ?? "";
}

/** www on the live host redirects to the apex, matching the current Vercel domain setting. */
export function proxy(request: NextRequest) {
  const hostname = hostnameOf(request);
  if (hostname === LIVE_WWW) {
    const url = request.nextUrl.clone();
    url.hostname = LIVE_APEX;
    url.protocol = "https:";
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  const response = NextResponse.next();
  if (hostname.endsWith(".workers.dev")) {
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

export const config = {
  matcher: "/:path*",
};
