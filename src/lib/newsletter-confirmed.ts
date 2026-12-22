import { createHash } from "node:crypto";
import { PostHog } from "posthog-node";
import type { SignupAnalytics } from "@/lib/attribution";
import type { NewsletterId } from "@/lib/newsletters";

const DEFAULT_HOST = "https://eu.i.posthog.com";
const SHUTDOWN_MS = 2000;

/**
 * SHA-256 of the seed, laid out as a UUID v5 (name-based, RFC variant).
 * The same email and newsletter always produce the same id, so a second
 * click on the confirmation link does not count twice.
 */
export function deterministicUuid(seed: string): string {
  const hash = createHash("sha256").update(seed).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** A stable id when the signup did not carry a PostHog distinct id. Not reversible to the address. */
export function fallbackDistinctId(email: string): string {
  const normalised = email.trim().toLowerCase();
  return `prw_${createHash("sha256").update(normalised).digest("hex").slice(0, 16)}`;
}

// Dynamic lookup so Next does not inline NEXT_PUBLIC_* into the server bundle.
function runtimeEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function siteId(): string {
  return runtimeEnv("NEXT_PUBLIC_SITE_ID") || "prw";
}

async function shutdownWithin(client: PostHog, ms: number): Promise<void> {
  await Promise.race([
    client.shutdown(ms).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}

/**
 * Fired from /api/confirm only after the contact is added. The address builds
 * the distinct id and the dedupe uuid; it is never an event property.
 * No project key is a no-op. shutdown is capped so a slow ingest cannot hold
 * the confirmation response.
 */
export async function captureNewsletterConfirmed(input: {
  email: string;
  newsletter: NewsletterId;
  analytics: SignupAnalytics | null;
}): Promise<void> {
  const key = runtimeEnv("NEXT_PUBLIC_POSTHOG_KEY");
  if (!key) return;

  const analytics = input.analytics;
  const email = input.email.trim().toLowerCase();
  const client = new PostHog(key, {
    host: runtimeEnv("NEXT_PUBLIC_POSTHOG_HOST") || DEFAULT_HOST,
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: SHUTDOWN_MS,
    fetchRetryCount: 0,
  });

  try {
    const properties: Record<string, unknown> = {
      site: siteId(),
      utm_source: analytics?.utm_source ?? (analytics?.ref_host ? "referral" : "direct"),
      utm_medium: analytics?.utm_medium ?? null,
      utm_campaign: analytics?.utm_campaign ?? null,
      utm_content: analytics?.utm_content ?? null,
      ref_host: analytics?.ref_host ?? null,
      landing_path: analytics?.landing_path ?? null,
      signup_location: analytics?.signup_location ?? null,
      $process_person_profile: false,
      $current_url: "https://theplatformrewind.com/confirmed",
      $host: "theplatformrewind.com",
    };
    if (typeof analytics?.issue === "number") properties.issue = analytics.issue;

    client.capture({
      distinctId: analytics?.distinct_id || fallbackDistinctId(email),
      event: "newsletter_confirmed",
      uuid: deterministicUuid(`prw-confirm-${email}-${input.newsletter}`),
      properties,
    });
  } finally {
    await shutdownWithin(client, SHUTDOWN_MS);
  }
}
