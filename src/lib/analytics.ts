import posthog from "posthog-js";
import { captureFirstTouch } from "@/lib/attribution";
import { pushRawlyticsEvent } from "@/lib/rawlytics";

const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";

export function siteId(): string {
  const value = process.env.NEXT_PUBLIC_SITE_ID?.trim();
  return value || "prw";
}

export function isPostHogConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim());
}

export function initPostHog(): boolean {
  if (typeof window === "undefined") return false;
  captureFirstTouch();
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return false;

  if (!posthog.__loaded) {
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST,
      person_profiles: "identified_only",
      capture_pageview: false,
      capture_pageleave: true,
      // Cookieless: nothing in cookies or localStorage, no autocapture, no replays (EU/GDPR).
      persistence: "memory",
      autocapture: false,
      disable_session_recording: true,
    });
  }
  posthog.register({ site: siteId() });

  return posthog.__loaded;
}

export function captureEvent(event: string, properties?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  pushRawlyticsEvent(event, properties);
  if (!posthog.__loaded && !initPostHog()) return;
  if (!posthog.__loaded) return;
  posthog.capture(event, properties);
}

/** The browser's PostHog id, so a later server event can join the same funnel person. */
export function getPostHogDistinctId(): string | null {
  if (!initPostHog()) return null;
  try {
    const id = posthog.get_distinct_id();
    if (typeof id !== "string") return null;
    const cleaned = id.trim();
    if (!cleaned || cleaned.length > 200 || !/^[\w$.:-]+$/.test(cleaned)) return null;
    return cleaned;
  } catch {
    return null;
  }
}

export function failureReason(status?: number, fallback = "request_failed"): string {
  if (typeof status === "number" && Number.isFinite(status) && status > 0) {
    return String(status);
  }
  return fallback;
}
