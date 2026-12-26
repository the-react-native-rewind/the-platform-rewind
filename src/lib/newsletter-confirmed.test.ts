import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ph = vi.hoisted(() => ({
  capture: vi.fn(),
  shutdown: vi.fn(async () => undefined),
  keys: [] as string[],
  options: [] as Array<{ host?: string; requestTimeout?: number; fetchRetryCount?: number }>,
}));

vi.mock("posthog-node", () => ({
  PostHog: class {
    constructor(key: string, options: { host?: string; requestTimeout?: number; fetchRetryCount?: number }) {
      ph.keys.push(key);
      ph.options.push(options);
    }
    capture = ph.capture;
    shutdown = ph.shutdown;
  },
}));

import { captureNewsletterConfirmed, deterministicUuid, fallbackDistinctId } from "@/lib/newsletter-confirmed";

const EMAIL = "Reader@Example.com";

beforeEach(() => {
  ph.capture.mockReset();
  ph.shutdown.mockReset();
  ph.shutdown.mockResolvedValue(undefined);
  ph.keys.length = 0;
  ph.options.length = 0;
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_ID", "");
  vi.stubEnv("CONFIRM_SECRET", "");
});

describe("newsletter_confirmed", () => {
  it("does nothing without a project key", async () => {
    await captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics: null });
    expect(ph.capture).not.toHaveBeenCalled();
    expect(ph.keys).toEqual([]);
  });

  it("uses the signed distinct id, a stable uuid, and never the email", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_ID", "prw");
    const analytics = {
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "prw_1",
      utm_content: "post_a",
      ref_host: "news.ycombinator.com",
      landing_path: "/",
      signup_location: "terminal" as const,
      distinct_id: "ph_visitor.1",
      issue: 4,
    };
    await captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics });
    await captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics });
    expect(ph.keys).toEqual(["phc_test", "phc_test"]);
    expect(ph.options).toEqual([
      { host: "https://eu.i.posthog.com", flushAt: 1, flushInterval: 0, requestTimeout: 2000, fetchRetryCount: 0 },
      { host: "https://eu.i.posthog.com", flushAt: 1, flushInterval: 0, requestTimeout: 2000, fetchRetryCount: 0 },
    ]);
    expect(ph.shutdown).toHaveBeenCalledTimes(2);
    expect(ph.shutdown).toHaveBeenCalledWith(2000);
    const [first, second] = ph.capture.mock.calls.map((call) => call[0]);
    expect(first).toMatchObject({
      distinctId: "ph_visitor.1",
      event: "newsletter_confirmed",
      uuid: deterministicUuid(`prw-confirm-${EMAIL.toLowerCase()}-agentic`),
      properties: {
        site: "prw",
        utm_source: "linkedin",
        utm_medium: "social",
        utm_campaign: "prw_1",
        utm_content: "post_a",
        ref_host: "news.ycombinator.com",
        landing_path: "/",
        signup_location: "terminal",
        issue: 4,
        $process_person_profile: false,
        $current_url: "https://theplatformrewind.com/confirmed",
        $host: "theplatformrewind.com",
      },
    });
    expect(second.uuid).toBe(first.uuid);
    expect(deterministicUuid(`prw-confirm-${EMAIL.toLowerCase()}-react-native`)).not.toBe(first.uuid);
    expect(deterministicUuid("prw-confirm-one")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    const encoded = JSON.stringify(ph.capture.mock.calls);
    expect(encoded.toLowerCase()).not.toContain(EMAIL.toLowerCase());
    expect(encoded).not.toContain("@");
  });

  it("uses a keyed HMAC fallback distinct id when the token has none", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.stubEnv("CONFIRM_SECRET", "secret-one");
    await captureNewsletterConfirmed({
      email: EMAIL,
      newsletter: "react-native",
      analytics: { ref_host: "news.ycombinator.com" },
    });
    const event = ph.capture.mock.calls[0][0];
    expect(event.distinctId).toBe(fallbackDistinctId(EMAIL, "secret-one"));
    const plain = createHash("sha256").update(EMAIL.toLowerCase()).digest("hex");
    expect(event.distinctId).not.toContain(plain.slice(0, 16));
    expect(event.uuid).not.toBe(deterministicUuid(`prw-confirm-${EMAIL.toLowerCase()}-react-native`));
    expect(event.properties.utm_source).toBe("referral");
    expect(event.properties.issue).toBeUndefined();
    expect(ph.options[0]?.host).toBe("https://eu.i.posthog.com");
    expect(JSON.stringify(event)).not.toContain("@");
  });

  it("gives different fallback ids for different secrets", () => {
    const one = fallbackDistinctId(EMAIL, "secret-one");
    const two = fallbackDistinctId(EMAIL, "secret-two");
    expect(one).toMatch(/^prw_[0-9a-f]{32}$/);
    expect(two).not.toBe(one);
    expect(fallbackDistinctId(" reader@example.com ", "secret-one")).toBe(one);
  });

  it("skips the server event without a browser id or a secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    expect(fallbackDistinctId(EMAIL, "")).toBeNull();
    await expect(
      captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics: { ref_host: "x.com" } }),
    ).resolves.toBeUndefined();
    expect(ph.capture).not.toHaveBeenCalled();
    expect(ph.keys).toHaveLength(0);
  });

  it("still uses the browser id when there is no secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    await captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics: { distinct_id: "browser-123" } });
    expect(ph.capture.mock.calls[0][0].distinctId).toBe("browser-123");
  });

  it("shuts the client down when capture throws", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.stubEnv("CONFIRM_SECRET", "secret-one");
    ph.capture.mockImplementationOnce(() => {
      throw new Error("posthog down");
    });
    await expect(captureNewsletterConfirmed({ email: EMAIL, newsletter: "agentic", analytics: null })).rejects.toThrow("posthog down");
    expect(ph.shutdown).toHaveBeenCalledTimes(1);
    expect(ph.shutdown).toHaveBeenCalledWith(2000);
  });
});
