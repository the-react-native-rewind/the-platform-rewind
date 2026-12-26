import { headers } from "next/headers";
import { analyticsScriptAllowed } from "@/lib/subscribe/unsubscribe-handoff";
import { PATHNAME_HEADER } from "@/proxy";

/**
 * Server Component. Renders Luke's parser-inserted async head script (PR #25)
 * so t.js can read document.currentScript. Never rendered on /unsubscribe or
 * /unsubscribe/*, including 404s there. Reads the path from the proxy header;
 * with no header (proxy skipped) it stays off.
 */
export async function RawlyticsScript() {
  const pathname = (await headers()).get(PATHNAME_HEADER);
  if (!pathname || !analyticsScriptAllowed(pathname)) return null;
  return <script async src="https://t.theplatformrewind.com/t.js" />;
}
