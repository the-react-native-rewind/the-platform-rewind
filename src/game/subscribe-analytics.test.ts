import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ph = vi.hoisted(() => ({
  __loaded: true,
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  get_distinct_id: vi.fn(() => "ph_visitor.1"),
}));

vi.mock("posthog-js", () => ({ default: ph }));

import { signup } from "@/game/api";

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

beforeEach(() => {
  ph.capture.mockReset();
  ph.init.mockReset();
  ph.register.mockReset();
  ph.__loaded = true;
  ph.get_distinct_id.mockReturnValue("ph_visitor.1");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_ID", "");
  const session = new MemoryStorage();
  const local = new MemoryStorage();
  vi.stubGlobal("window", {
    location: new URL("https://theplatformrewind.com/welcome?utm_source=LinkedIn&utm_medium=social&utm_campaign=prw_1&utm_content=post"),
    sessionStorage: session,
    localStorage: local,
  });
  vi.stubGlobal("document", { referrer: "https://www.news.ycombinator.com/item?id=1" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("subscribe_submitted", () => {
  it("fires after a successful signup and forwards attribution without the email", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        ok: true,
        lines: ["Almost in."],
        results: [{ id: "agentic", ok: true }, { id: "react-native", ok: false }],
        access: null,
        pending: true,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await signup("cadet@example.com", ["agentic", "react-native"], "", "terminal");
    expect(result.ok).toBe(true);
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({
      email: "cadet@example.com",
      newsletters: ["agentic", "react-native"],
      hp_field: "",
      signup_location: "terminal",
      distinct_id: "ph_visitor.1",
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "prw_1",
      utm_content: "post",
      ref_host: "news.ycombinator.com",
      landing_path: "/welcome",
    });
    expect(ph.register).toHaveBeenCalledWith({ site: "prw" });
    expect(ph.capture).toHaveBeenCalledWith("subscribe_submitted", {
      site: "prw",
      newsletters: ["agentic"],
      signup_location: "terminal",
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "prw_1",
      utm_content: "post",
      ref_host: "news.ycombinator.com",
      landing_path: "/welcome",
    });
    expect(JSON.stringify(ph.capture.mock.calls)).not.toContain("@");
  });

  it("does not record a honeypot submission", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, lines: [], results: [], pending: true })));
    await signup("cadet@example.com", ["agentic"], "https://spam.example", "quick");
    expect(ph.capture).not.toHaveBeenCalled();
  });

  it("does not record a rejected signup", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: false, error: "Slow down." }, { status: 429 })));
    await signup("cadet@example.com", ["agentic"], "", "cabinet");
    expect(ph.capture).not.toHaveBeenCalled();
  });
});
