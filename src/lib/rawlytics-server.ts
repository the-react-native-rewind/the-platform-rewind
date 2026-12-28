import "server-only";
import { sanitizeRawlyticsProps } from "@/lib/rawlytics-privacy";

const WEBHOOK_URL = "https://t.theplatformrewind.com/webhook";
const SITE_ID = "theplatformrewind.com";
const TIMEOUT_MS = 2000;

export type RawlyticsWebhookInput = {
  event: string;
  path: string;
  visitor_id: string;
  /** Optional idempotency key. Rawlytics ignores a repeat of the same value. */
  dedupe_key?: string;
  [key: string]: unknown;
};

function runtimeEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function safeProps(input: RawlyticsWebhookInput): Record<string, unknown> {
  const cleaned = sanitizeRawlyticsProps({
    path: input.path,
    visitor_id: input.visitor_id,
  });
  const body: Record<string, unknown> = {
    event: input.event,
    site_id: SITE_ID,
    path: typeof cleaned.path === "string" ? cleaned.path : "/",
    visitor_id: typeof cleaned.visitor_id === "string" ? cleaned.visitor_id : "anonymous",
  };
  const rest: Record<string, unknown> = { ...input };
  delete rest.event;
  delete rest.path;
  delete rest.visitor_id;
  delete rest.site_id;
  Object.assign(body, sanitizeRawlyticsProps(rest));
  return body;
}

/**
 * Server-side Rawlytics ingest. Missing `RAWLYTICS_WEBHOOK_SECRET` is a no-op.
 * Failures never throw: a webhook outage must not change the API response.
 */
export async function sendRawlyticsWebhook(input: RawlyticsWebhookInput): Promise<void> {
  const secret = runtimeEnv("RAWLYTICS_WEBHOOK_SECRET");
  if (!secret) return;

  try {
    await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(safeProps(input)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Swallow network, timeout, and abort errors.
  }
}
