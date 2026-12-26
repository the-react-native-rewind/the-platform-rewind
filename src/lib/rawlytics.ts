/**
 * First-party Rawlytics dual-write. Pushes the same event names PostHog already
 * records onto `window.dataLayer` so `t.js` can pick them up. Never sends email.
 *
 * `join_completed` is recorded by the server webhook after `/api/group` writes
 * the application. The pixel and the webhook hash visitors differently, so a
 * client copy cannot be deduplicated. PostHog still receives `join_completed`
 * through `captureEvent`.
 */

const EMAIL_LIKE = /@/;
const SERVER_ONLY_EVENTS = new Set(["join_completed"]);

type DataLayerEntry = Record<string, unknown> & { event?: string };

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[];
  }
}

function withoutPii(properties?: Record<string, unknown>): Record<string, unknown> {
  if (!properties) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (key === "email" || key === "event") continue;
    if (typeof value === "string" && EMAIL_LIKE.test(value)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

/** Push `{ event, ...props }` for the Rawlytics pixel. No-op during SSR. */
export function pushRawlyticsEvent(event: string, properties?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (SERVER_ONLY_EVENTS.has(event)) return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...withoutPii(properties) });
  } catch {
    // A blocked or missing dataLayer must never break the page.
  }
}
