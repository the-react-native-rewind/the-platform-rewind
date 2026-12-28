import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendRawlyticsWebhook } from "@/lib/rawlytics-server";

beforeEach(() => {
  vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sendRawlyticsWebhook", () => {
  it("does nothing when the webhook secret is unset", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await sendRawlyticsWebhook({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: "prw_abc",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POSTs the expected body and bearer header", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendRawlyticsWebhook({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: "ph_visitor.1",
      newsletter: "agentic",
      utm_source: "linkedin",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://t.theplatformrewind.com/webhook");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer rw_secret",
      "Content-Type": "application/json",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init.body))).toEqual({
      event: "newsletter_confirmed",
      site_id: "theplatformrewind.com",
      path: "/confirmed",
      visitor_id: "ph_visitor.1",
      newsletter: "agentic",
      utm_source: "linkedin",
    });
  });

  it("forwards an optional top-level dedupe_key", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendRawlyticsWebhook({
      event: "join_completed",
      path: "/join",
      visitor_id: "prw_deadbeef",
      dedupe_key: "join_completed:prw_deadbeef",
    });

    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({
      event: "join_completed",
      site_id: "theplatformrewind.com",
      path: "/join",
      visitor_id: "prw_deadbeef",
      dedupe_key: "join_completed:prw_deadbeef",
    });
  });

  it("forwards a newsletter_confirmed dedupe_key without an email", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendRawlyticsWebhook({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: "ph_visitor.1",
      newsletter: "agentic",
      dedupe_key: "newsletter_confirmed:prw_deadbeef:agentic",
    });

    const body = String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).not.toContain("@");
    expect(JSON.parse(body)).toEqual({
      event: "newsletter_confirmed",
      site_id: "theplatformrewind.com",
      path: "/confirmed",
      visitor_id: "ph_visitor.1",
      newsletter: "agentic",
      dedupe_key: "newsletter_confirmed:prw_deadbeef:agentic",
    });
  });

  it("strips query strings, names, phones, and raw tokens", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendRawlyticsWebhook({
      event: "newsletter_confirmed",
      path: "/confirmed?token=raw-token",
      visitor_id: "prw_deadbeef",
      name: "Ada",
      phone: "07700900123",
      comment: "Please slow down",
      landing_path: "/unsubscribe?e=reader%40example.com&t=raw-token",
    });

    const body = String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).not.toContain("raw-token");
    expect(body).not.toContain("Ada");
    expect(body).not.toContain("07700900123");
    expect(body).not.toContain("Please slow down");
    expect(JSON.parse(body)).toEqual({
      event: "newsletter_confirmed",
      site_id: "theplatformrewind.com",
      path: "/confirmed",
      visitor_id: "prw_deadbeef",
      landing_path: "/unsubscribe",
    });
  });

  it("never includes a raw email", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendRawlyticsWebhook({
      event: "join_completed",
      path: "/join",
      visitor_id: "prw_deadbeef",
      email: "ada@example.com",
      note: "write to ada@example.com",
    });

    const body = String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).not.toContain("@");
    expect(body).not.toContain("ada");
    expect(JSON.parse(body)).toEqual({
      event: "join_completed",
      site_id: "theplatformrewind.com",
      path: "/join",
      visitor_id: "prw_deadbeef",
    });
  });

  it("swallows fetch failures so the caller is unaffected", async () => {
    vi.stubEnv("RAWLYTICS_WEBHOOK_SECRET", "rw_secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    await expect(
      sendRawlyticsWebhook({ event: "join_completed", path: "/join", visitor_id: "prw_1" }),
    ).resolves.toBeUndefined();
  });
});
