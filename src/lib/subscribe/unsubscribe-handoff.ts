/**
 * Email links carry the address and token in the query string. The proxy moves
 * them into a short-lived HttpOnly cookie and 303s to a clean /unsubscribe, so
 * no analytics script, Referer header or browser history ever sees them.
 */
export const UNSUBSCRIBE_HANDOFF_COOKIE = "prw_unsub";
export const UNSUBSCRIBE_HANDOFF_MAX_AGE_S = 15 * 60;
const MOVED = ["n", "e", "t", "s"] as const;

export function splitUnsubscribeQuery(params: URLSearchParams): { cookie: string; rest: string } | null {
  if (!params.get("e") && !params.get("t")) return null;
  const moved = new URLSearchParams();
  const rest = new URLSearchParams();
  for (const [key, value] of params) {
    if ((MOVED as readonly string[]).includes(key)) moved.append(key, value);
    else rest.append(key, value);
  }
  const restText = rest.toString();
  return { cookie: moved.toString(), rest: restText ? `?${restText}` : "" };
}

export function readUnsubscribeHandoff(value: string | undefined): Record<string, string> {
  if (!value) return {};
  const out: Record<string, string> = {};
  try {
    const params = new URLSearchParams(value);
    for (const key of MOVED) {
      const item = params.get(key);
      if (item) out[key] = item.slice(0, 2000);
    }
  } catch {
    return {};
  }
  return out;
}

/** t.js logs pathname + search, so it never runs on the unsubscribe screens. */
export function analyticsScriptAllowed(pathname: string | null | undefined): boolean {
  return !(pathname ?? "").startsWith("/unsubscribe");
}
