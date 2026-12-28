/**
 * First-party Rawlytics dual-write. Pushes the same event names PostHog already
 * records onto `window.dataLayer` so `t.js` can pick them up. Never sends email.
 *
 * `join_completed` is recorded by the server webhook after `/api/group` writes
 * the application. The pixel and the webhook hash visitors differently, so a
 * client copy cannot be deduplicated. PostHog still receives `join_completed`
 * through `captureEvent`.
 */

import { sanitizeRawlyticsProps } from "@/lib/rawlytics-privacy";

const SERVER_ONLY_EVENTS = new Set(["join_completed"]);

type DataLayerEntry = Record<string, unknown> & { event?: string };

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[];
  }
}

/** Push `{ event, ...props }` for the Rawlytics pixel. No-op during SSR. */
export function pushRawlyticsEvent(event: string, properties?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (SERVER_ONLY_EVENTS.has(event)) return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...sanitizeRawlyticsProps(properties) });
  } catch {
    // A blocked or missing dataLayer must never break the page.
  }
}
