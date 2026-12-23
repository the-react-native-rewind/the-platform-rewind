import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as unsubscribePost } from "@/app/api/unsubscribe/route";
import { POST as feedbackPost } from "@/app/api/unsubscribe/feedback/route";
import { POST as requestLinkPost } from "@/app/api/unsubscribe/request-link/route";
import { contactUnsubscribeToken, signFeedbackToken } from "@/lib/subscribe/unsubscribe-token";

const rawlytics = vi.hoisted(() => ({
  sendRawlyticsWebhook: vi.fn(async (input: Record<string, unknown>) => {
    void input;
  }),
}));
const notion = vi.hoisted(() => ({
  saveUnsubscribeFeedback: vi.fn(async () => "saved" as const),
}));

vi.mock("@/lib/rawlytics-server", () => rawlytics);
vi.mock("@/lib/subscribe/unsubscribe-notion", () => notion);

const SECRET = "s".repeat(32);

let ipCounter = 0;
function post(handler: (request: Request) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = {}) {
  ipCounter += 1;
  return handler(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.1.0.${ipCounter}`, ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function clearEnv() {
  for (const name of [
    "RESEND_API_KEY",
    "RESEND_AGENTIC_SEGMENT_ID",
    "RESEND_REACT_NATIVE_SEGMENT_ID",
    "RESEND_REACT_NATIVE_TOPIC_ID",
    "RESEND_AGENTIC_TOPIC_ID",
    "CONFIRM_SECRET",
    "CONFIRM_FROM",
    "UNSUBSCRIBE_TOKEN_SECRET",
    "SUBSCRIBE_TOKEN_SECRET",
    "UNSUBSCRIBE_FROM",
    "SITE_URL",
    "VERCEL_ENV",
    "NOTION_API_KEY",
    "NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID",
    "RAWLYTICS_WEBHOOK_SECRET",
  ]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("SITE_URL", "https://example.test");
  vi.stubEnv("CONFIRM_SECRET", SECRET);
}

beforeEach(() => {
  clearEnv();
  rawlytics.sendRawlyticsWebhook.mockReset();
  rawlytics.sendRawlyticsWebhook.mockResolvedValue(undefined);
  notion.saveUnsubscribeFeedback.mockReset();
  notion.saveUnsubscribeFeedback.mockResolvedValue("saved");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/unsubscribe", () => {
  it("rejects an invalid token and never calls Resend", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const response = await post(unsubscribePost, "/api/unsubscribe", {
      email: "reader@example.com",
      newsletter: "rnr",
      token: "nope",
      source: "welcome",
      unsubscribeAll: false,
    });
    expect(response.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("opts out of the RNR topic and segment, and never sets global unsubscribed", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_REACT_NATIVE_SEGMENT_ID", "seg_rnr");
    vi.stubEnv("RESEND_REACT_NATIVE_TOPIC_ID", "topic_rnr");
    const email = "reader@example.com";
    const token = contactUnsubscribeToken(SECRET, email);
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/topics") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ data: [{ id: "topic_rnr", subscription: "opt_in" }] }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const response = await post(unsubscribePost, "/api/unsubscribe", {
      email,
      newsletter: "rnr",
      token,
      source: "welcome",
      unsubscribeAll: false,
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.alreadyUnsubscribed).toBe(false);
    expect(typeof body.feedbackToken).toBe("string");

    const calls = fetchSpy.mock.calls as unknown as [string, RequestInit][];
    const patch = calls.find((call) => call[1]?.method === "PATCH");
    expect(patch?.[0]).toBe("https://api.resend.com/contacts/reader%40example.com/topics");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual([{ id: "topic_rnr", subscription: "opt_out" }]);
    expect(calls.some((call) => call[1]?.method === "DELETE" && String(call[0]).includes("/segments/seg_rnr"))).toBe(true);
    expect(calls.some((call) => String(call[1]?.body ?? "").includes("unsubscribed"))).toBe(false);
  });

  it("opts out of both lists when unsubscribeAll is true", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_REACT_NATIVE_SEGMENT_ID", "seg_rnr");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_arw");
    vi.stubEnv("RESEND_REACT_NATIVE_TOPIC_ID", "topic_rnr");
    vi.stubEnv("RESEND_AGENTIC_TOPIC_ID", "topic_arw");
    const email = "reader@example.com";
    const token = contactUnsubscribeToken(SECRET, email);
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const response = await post(unsubscribePost, "/api/unsubscribe", {
      email,
      newsletter: "rnr",
      token,
      source: "broadcast",
      unsubscribeAll: true,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).newsletter).toBe("all");
    const patch = (fetchSpy.mock.calls as unknown as [string, RequestInit][]).find((call) => call[1]?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual([
      { id: "topic_rnr", subscription: "opt_out" },
      { id: "topic_arw", subscription: "opt_out" },
    ]);
  });
});

describe("POST /api/unsubscribe/feedback", () => {
  it("writes Notion and sends a count-only Rawlytics event", async () => {
    const email = "reader@example.com";
    const feedbackToken = signFeedbackToken(SECRET, email, "rnr");
    const response = await post(feedbackPost, "/api/unsubscribe/feedback", {
      email,
      newsletter: "rnr",
      source: "welcome",
      reason: "Too many emails",
      comment: "Please slow down",
      feedbackToken,
    });
    expect(response.status).toBe(200);
    expect(notion.saveUnsubscribeFeedback).toHaveBeenCalledWith({
      email,
      newsletter: "rnr",
      source: "welcome",
      reason: "Too many emails",
      comment: "Please slow down",
    });
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledTimes(1);
    const event = rawlytics.sendRawlyticsWebhook.mock.calls[0]?.[0];
    expect(event).toBeDefined();
    if (!event) throw new Error("missing Rawlytics event");
    expect(event).toMatchObject({
      event: "unsubscribe_feedback",
      path: "/unsubscribe",
      reason: "Too many emails",
      newsletter: "rnr",
      source: "welcome",
    });
    expect(JSON.stringify(event)).not.toContain("@");
    expect(JSON.stringify(event)).not.toContain("Please slow down");
    expect(event).not.toHaveProperty("email");
    expect(event).not.toHaveProperty("comment");
  });

  async function sendFeedback(email: string) {
    return post(feedbackPost, "/api/unsubscribe/feedback", {
      email,
      newsletter: "rnr",
      source: "welcome",
      reason: "Too many emails",
      feedbackToken: signFeedbackToken(SECRET, email, "rnr"),
    });
  }

  it("keys the Rawlytics visitor id with CONFIRM_SECRET, never a plain email hash", async () => {
    const { createHash } = await import("node:crypto");
    const email = "reader@example.com";
    vi.stubEnv("UNSUBSCRIBE_TOKEN_SECRET", SECRET);
    expect((await sendFeedback(email)).status).toBe(200);
    const first = String(rawlytics.sendRawlyticsWebhook.mock.calls[0]?.[0]?.visitor_id);
    expect(first).toMatch(/^prw_[0-9a-f]{32}$/);
    const plain = createHash("sha256").update(email).digest("hex");
    expect(first).not.toContain(plain.slice(0, 32));
    vi.stubEnv("CONFIRM_SECRET", "another-confirm-secret");
    expect((await sendFeedback(email)).status).toBe(200);
    const second = String(rawlytics.sendRawlyticsWebhook.mock.calls[1]?.[0]?.visitor_id);
    expect(second).toMatch(/^prw_[0-9a-f]{32}$/);
    expect(second).not.toBe(first);
  });

  it("skips the Rawlytics event without CONFIRM_SECRET but still saves the feedback", async () => {
    vi.stubEnv("UNSUBSCRIBE_TOKEN_SECRET", SECRET);
    vi.stubEnv("CONFIRM_SECRET", "");
    const response = await sendFeedback("reader@example.com");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(notion.saveUnsubscribeFeedback).toHaveBeenCalledTimes(1);
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });
});

describe("POST /api/unsubscribe/request-link", () => {
  it("emails a signed link and does not reveal list membership", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("CONFIRM_FROM", "Luke @ The Platform Rewind <hello@example.test>");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const response = await post(requestLinkPost, "/api/unsubscribe/request-link", {
      email: "reader@example.com",
      newsletter: "arw",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    const sent = JSON.parse(String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.to).toEqual(["reader@example.com"]);
    expect(sent.from).toContain("Luke @ The Platform Rewind");
    expect(sent.text).toContain("https://example.test/unsubscribe?n=arw&e=reader%40example.com&t=");
    expect(sent.text).toContain("&s=website");
  });
});
