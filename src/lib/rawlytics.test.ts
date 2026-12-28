import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ph = vi.hoisted(() => ({
  __loaded: true,
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  get_distinct_id: vi.fn(() => "ph_visitor.1"),
}));

vi.mock("posthog-js", () => ({ default: ph }));

import { captureEvent } from "@/lib/analytics";
import { pushRawlyticsEvent } from "@/lib/rawlytics";

beforeEach(() => {
  ph.capture.mockReset();
  ph.init.mockReset();
  ph.register.mockReset();
  ph.__loaded = true;
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  vi.stubGlobal("window", { dataLayer: undefined as unknown[] | undefined });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("pushRawlyticsEvent", () => {
  it("initializes dataLayer and pushes { event, ...props }", () => {
    pushRawlyticsEvent("join_started", { step: "name", step_index: 1 });
    expect(window.dataLayer).toEqual([{ event: "join_started", step: "name", step_index: 1 }]);
  });

  it("appends to an existing dataLayer", () => {
    window.dataLayer = [{ event: "page_view" }];
    pushRawlyticsEvent("subscribe_submitted", { site: "prw" });
    expect(window.dataLayer).toEqual([
      { event: "page_view" },
      { event: "subscribe_submitted", site: "prw" },
    ]);
  });

  it("drops email-like properties", () => {
    pushRawlyticsEvent("join_submitted", { email: "cadet@example.com", step: "commit", note: "hi@there" });
    expect(window.dataLayer).toEqual([{ event: "join_submitted", step: "commit" }]);
    expect(JSON.stringify(window.dataLayer)).not.toContain("@");
  });

  it("strips query strings and encoded emails from page URLs", () => {
    pushRawlyticsEvent("$pageview", {
      $current_url: "https://theplatformrewind.com/unsubscribe?n=rnr&e=reader%40example.com&t=raw-token",
    });
    expect(window.dataLayer).toEqual([
      { event: "$pageview", $current_url: "https://theplatformrewind.com/unsubscribe" },
    ]);
    expect(JSON.stringify(window.dataLayer)).not.toContain("raw-token");
    expect(JSON.stringify(window.dataLayer)).not.toContain("reader");
  });

  it("drops names, phones, free-text answers, and raw tokens", () => {
    pushRawlyticsEvent("score_submitted", {
      firstName: "Ada",
      phone: "+44 7700 900123",
      token: "abc123",
      comment: "Please slow down",
      step: "capture",
    });
    expect(window.dataLayer).toEqual([{ event: "score_submitted", step: "capture" }]);
  });

  it("is a no-op during SSR", () => {
    vi.stubGlobal("window", undefined);
    expect(() => pushRawlyticsEvent("join_started")).not.toThrow();
  });

  it("does not push join_completed; that event is recorded by the server webhook", () => {
    window.dataLayer = [{ event: "page_view" }];
    pushRawlyticsEvent("join_completed");
    expect(window.dataLayer).toEqual([{ event: "page_view" }]);
  });

  it("still pushes the other join funnel events", () => {
    pushRawlyticsEvent("join_started");
    pushRawlyticsEvent("join_step_viewed", { step: "name", step_index: 1 });
    pushRawlyticsEvent("join_step_completed", { step: "name", step_index: 1 });
    pushRawlyticsEvent("join_submitted");
    expect(window.dataLayer).toEqual([
      { event: "join_started" },
      { event: "join_step_viewed", step: "name", step_index: 1 },
      { event: "join_step_completed", step: "name", step_index: 1 },
      { event: "join_submitted" },
    ]);
  });
});

describe("captureEvent dual-write", () => {
  it("still records the PostHog event and also pushes to dataLayer", () => {
    captureEvent("score_started");
    expect(ph.capture).toHaveBeenCalledWith("score_started", undefined);
    expect(window.dataLayer).toEqual([{ event: "score_started" }]);
  });

  it("forwards the same properties to both sinks", () => {
    captureEvent("join_step_completed", { step: "name", step_index: 1 });
    expect(ph.capture).toHaveBeenCalledWith("join_step_completed", { step: "name", step_index: 1 });
    expect(window.dataLayer).toEqual([{ event: "join_step_completed", step: "name", step_index: 1 }]);
  });

  it("still records join_completed in PostHog without pushing it to Rawlytics", () => {
    captureEvent("join_completed");
    expect(ph.capture).toHaveBeenCalledWith("join_completed", undefined);
    expect(window.dataLayer).toBeUndefined();
  });
});
