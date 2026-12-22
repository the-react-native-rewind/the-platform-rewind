import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureFirstTouch,
  getAttribution,
  readSignupAnalytics,
  sanitizeAttribution,
  sanitizeDistinctId,
  sanitizeIssue,
  sanitizeSignupLocation,
} from "@/lib/attribution";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
}

function installBrowser(href: string, referrer = "") {
  const session = new MemoryStorage();
  const local = new MemoryStorage();
  const location = new URL(href);
  vi.stubGlobal("window", { location, sessionStorage: session, localStorage: local });
  vi.stubGlobal("document", { referrer });
  return { session, local };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("first-touch attribution", () => {
  it("records the landing query once and ignores a later campaign", () => {
    const { session, local } = installBrowser(
      "https://theplatformrewind.com/welcome?utm_source=%20LinkedIn%20&utm_medium=Social&utm_campaign=prw_1&utm_content=Post_A",
      "https://www.news.ycombinator.com/item?id=1",
    );
    captureFirstTouch();
    const first = getAttribution();
    expect(first).toMatchObject({
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "prw_1",
      utm_content: "post_a",
      ref_host: "news.ycombinator.com",
      landing_path: "/welcome",
    });
    expect(first?.first_seen_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(session.getItem("prw_attr")).toBe(local.getItem("prw_attr"));

    const browser = window as unknown as { location: URL };
    browser.location = new URL("https://theplatformrewind.com/elsewhere?utm_source=reddit");
    vi.stubGlobal("document", { referrer: "https://reddit.com/r/reactnative" });
    captureFirstTouch();
    expect(getAttribution()?.utm_source).toBe("linkedin");
    expect(getAttribution()?.landing_path).toBe("/welcome");
  });

  it("reads localStorage when the session copy is gone", () => {
    const { session, local } = installBrowser("https://theplatformrewind.com/");
    local.setItem("prw_attr", JSON.stringify({ utm_source: "linkedin", landing_path: "/" }));
    expect(getAttribution()).toMatchObject({ utm_source: "linkedin", landing_path: "/" });
    expect(session.getItem("prw_attr")).toBeNull();
  });

  it("drops our own hosts and keeps a lookalike host", () => {
    installBrowser("https://theplatformrewind.com/", "https://www.theplatformrewind.com/room");
    captureFirstTouch();
    expect(getAttribution()?.ref_host).toBeUndefined();

    installBrowser("https://platformrewind.com/", "https://localhost:3000/");
    captureFirstTouch();
    expect(getAttribution()?.ref_host).toBeUndefined();

    installBrowser("https://theplatformrewind.com/", "https://eviltheplatformrewind.com/post");
    captureFirstTouch();
    expect(getAttribution()?.ref_host).toBe("eviltheplatformrewind.com");
  });
});

describe("signup analytics validation", () => {
  it("keeps the whitelist, the case of a path, and drops an email smuggled in", () => {
    expect(
      sanitizeAttribution({
        utm_source: "  LinkedIn ",
        utm_campaign: "x".repeat(140),
        landing_path: "/Room",
        first_seen_at: "2026-12-01T00:00:00.000Z",
        email: "reader@example.com",
        ref_host: " News.Ycombinator.com ",
      }),
    ).toEqual({
      utm_source: "linkedin",
      utm_campaign: "x".repeat(100),
      landing_path: "/Room",
      first_seen_at: "2026-12-01T00:00:00.000Z",
      ref_host: "news.ycombinator.com",
    });
    expect(readSignupAnalytics({
      utm_source: "linkedin",
      signup_location: "Terminal",
      distinct_id: "ph_abc.1-visitor:eu",
      issue: "4",
      email: "reader@example.com",
    })).toEqual({
      utm_source: "linkedin",
      signup_location: "terminal",
      distinct_id: "ph_abc.1-visitor:eu",
      issue: 4,
    });
    expect(sanitizeSignupLocation("popup-ish")).toBeNull();
    expect(sanitizeDistinctId("reader@example.com")).toBeNull();
    expect(sanitizeDistinctId("x".repeat(201))).toBeNull();
    expect(sanitizeIssue("61abc")).toBeNull();
    expect(sanitizeIssue(-1)).toBeNull();
  });
});
