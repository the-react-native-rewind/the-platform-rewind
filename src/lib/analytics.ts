import posthog from "posthog-js";

const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";

export function isPostHogConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim());
}

export function initPostHog(): boolean {
  if (typeof window === "undefined") return false;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return false;
  if (posthog.__loaded) return true;

  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST,
    person_profiles: "identified_only",
    capture_pageview: false,
    capture_pageleave: true,
  });

  return posthog.__loaded;
}

export function captureEvent(event: string, properties?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  if (!posthog.__loaded && !initPostHog()) return;
  if (!posthog.__loaded) return;
  posthog.capture(event, properties);
}

export function failureReason(status?: number, fallback = "request_failed"): string {
  if (typeof status === "number" && Number.isFinite(status) && status > 0) {
    return String(status);
  }
  return fallback;
}
