import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/subscribe/route";
import { GET as confirmGet, POST as confirmPost } from "@/app/api/confirm/route";
import { verifyConfirmToken, signConfirmToken } from "@/lib/subscribe/confirm";
import { contactUnsubscribeToken } from "@/lib/subscribe/unsubscribe-token";

const confirmed = vi.hoisted(() => ({
  captureNewsletterConfirmed: vi.fn(async () => undefined),
  fallbackDistinctId: vi.fn((email: string, secret: string) => (secret ? `prw_${email.trim().toLowerCase().slice(0, 4)}` : null)),
}));

const rawlytics = vi.hoisted(() => ({
  sendRawlyticsWebhook: vi.fn(async () => undefined),
}));

vi.mock("@/lib/newsletter-confirmed", () => confirmed);
vi.mock("@/lib/rawlytics-server", () => rawlytics);
import { normalizeEmail } from "@/lib/email";
import { checkAccess, UNSIGNED_ACCESS } from "@/lib/rewind/access";

let ipCounter = 0;
function post(body: unknown, headers: Record<string, string> = {}) {
  ipCounter += 1;
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return POST(
    new Request("http://localhost/api/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.0.0.${ipCounter}`, ...headers },
      body: raw,
    }),
  );
}

function streamOf(text: string, chunk = 512) {
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(offset, offset + chunk));
      offset += chunk;
    },
  });
}

const valid = { email: "reader@example.com", newsletters: ["agentic"], hp_field: "" };

function clearProviderEnv() {
  for (const name of [
    "RESEND_API_KEY",
    "RESEND_AGENTIC_SEGMENT_ID",
    "RESEND_AGENTIC_AUDIENCE_ID",
    "RESEND_REACT_NATIVE_SEGMENT_ID",
    "MAILERLITE_API_KEY",
    "MAILERLITE_GROUP_ID",
    "MAILERLITE_STATUS",
    "STRAPI_URL",
    "STRAPI_API_TOKEN",
    "CONFIRM_SECRET",
    "CONFIRM_FROM",
    "UNSUBSCRIBE_TOKEN_SECRET",
    "SUBSCRIBE_TOKEN_SECRET",
    "SITE_URL",
    "VERCEL_ENV",
    "NEXT_PUBLIC_POSTHOG_KEY",
    "NEXT_PUBLIC_POSTHOG_HOST",
    "NEXT_PUBLIC_SITE_ID",
    "RAWLYTICS_WEBHOOK_SECRET",
  ]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("SITE_URL", "https://example.test");
}

beforeEach(() => {
  clearProviderEnv();
  confirmed.captureNewsletterConfirmed.mockReset();
  confirmed.captureNewsletterConfirmed.mockResolvedValue(undefined);
  rawlytics.sendRawlyticsWebhook.mockReset();
  rawlytics.sendRawlyticsWebhook.mockResolvedValue(undefined);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("POST /api/subscribe", () => {
  it("mock mode: no keys, still answers a valid signup as a preview", async () => {
    const response = await post(valid);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, preview: true, mode: "mock", pending: false });
    expect(body.lines[0]).toMatch(/Preview only/);
    // A preview needs no confirmation, so the chat opens (unsigned, never a model in production).
    expect(body.access).toBe(UNSIGNED_ACCESS);
  });

  it("refuses to claim success in production without keys", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const response = await post(valid);
    expect(response.status).toBe(503);
  });

  it("rejects invalid emails", async () => {
    for (const email of ["", "nope", "a@b", "a b@example.com", "a@@example.com", "a..b@example.com", ".a@example.com", 42]) {
      const response = await post({ ...valid, email });
      expect(response.status, String(email)).toBe(400);
    }
    expect(normalizeEmail("  Reader@Example.com ")).toBe("reader@example.com");
  });

  it("rejects an unknown newsletter and a missing selection", async () => {
    expect((await post({ ...valid, newsletters: ["nope"] })).status).toBe(400);
    expect((await post({ ...valid, newsletters: [] })).status).toBe(400);
  });

  it("honeypot: pretends to succeed but never calls a provider", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg");
    const response = await post({ ...valid, hp_field: "http://spam.example" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, access: null, pending: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rate limit: the 9th request from one address in a window is a 429", async () => {
    const headers = { "x-real-ip": "203.0.113.9" };
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await post(valid, headers)).status);
    expect(statuses.slice(0, 8).every((status) => status === 200)).toBe(true);
    expect(statuses[8]).toBe(429);
    // another client is unaffected
    expect((await post(valid, { "x-real-ip": "203.0.113.10" })).status).toBe(200);
  });

  it("rate limit falls back to x-forwarded-for", async () => {
    const headers = { "x-real-ip": "", "x-forwarded-for": "198.51.100.7, 10.1.1.1" };
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await post(valid, headers)).status);
    expect(statuses[8]).toBe(429);
  });

  it("caps the body at 2 KB (declared and streamed)", async () => {
    const big = { ...valid, hp_field: "x".repeat(3000) };
    expect((await post(big)).status).toBe(413);
    const lying = await post(valid, { "content-length": "9999" });
    expect(lying.status).toBe(413);
  });

  it("caps a streamed body with no content-length at 2 KB", async () => {
    const response = await POST(
      new Request("http://localhost/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": "10.9.9.1" },
        body: streamOf(JSON.stringify({ ...valid, hp_field: "x".repeat(4000) })),
        duplex: "half",
      } as RequestInit),
    );
    expect(response.status).toBe(413);
  });

  it("rejects cross-site POSTs with a 403 and allows same-origin, same-site, none and no header", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect((await post(valid, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    for (const site of ["same-origin", "same-site", "none"]) {
      expect((await post(valid, { "sec-fetch-site": site })).status, site).toBe(200);
    }
    expect((await post(valid)).status).toBe(200);
  });

  it("rejects non-JSON bodies", async () => {
    expect((await post("not json")).status).toBe(400);
  });
});

describe("double opt-in", () => {
  it("MailerLite: creates the subscriber as unconfirmed", async () => {
    vi.stubEnv("MAILERLITE_API_KEY", "ml_test");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchSpy);
    const response = await post({ ...valid, newsletters: ["react-native"] });
    const body = await response.json();
    expect(response.status).toBe(200);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://connect.mailerlite.com/api/subscribers");
    expect(JSON.parse(String(init.body))).toMatchObject({ email: "reader@example.com", status: "unconfirmed" });
    expect(body.lines.join(" ")).toMatch(/confirm/i);
  });

  it("Resend: sends a confirmation email and does not create the contact yet", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
    vi.stubEnv("CONFIRM_SECRET", "s".repeat(32));
    vi.stubEnv("CONFIRM_FROM", "The Agentic Rewind <hello@mail.example>");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const response = await post(valid);
    expect(response.status).toBe(200);
    // Pending confirmation: no access token and no session until the link is used.
    expect(await response.clone().json()).toMatchObject({ access: null, pending: true });
    const calls = fetchSpy.mock.calls as unknown as [string, RequestInit][];
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("https://api.resend.com/emails");
    const sent = JSON.parse(String(calls[0][1].body));
    expect(sent.to).toEqual(["reader@example.com"]);
    expect(sent.text).toContain("https://example.test/confirmed/pending#token=");
    expect(sent.text).not.toContain("?token=");
    expect(sent.text).not.toContain("/api/confirm");
  });

  it("seals signup attribution into the confirmation token", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
    vi.stubEnv("CONFIRM_SECRET", "s".repeat(32));
    vi.stubEnv("CONFIRM_FROM", "The Agentic Rewind <hello@mail.example>");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const response = await post({
      ...valid,
      email: "attributed@example.com",
      utm_source: "LinkedIn",
      utm_medium: "Social",
      utm_campaign: "launch",
      utm_content: "post",
      ref_host: "news.ycombinator.com",
      landing_path: "/room",
      signup_location: "Terminal",
      distinct_id: "ph_visitor.1",
      issue: "4",
      email_address: "smuggled@example.com",
    });
    expect(response.status).toBe(200);
    const sent = JSON.parse(String((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    const token = decodeURIComponent(String(sent.text).split("#token=")[1]?.split(/\s/)[0] ?? "");
    expect(verifyConfirmToken("s".repeat(32), token)).toMatchObject({
      ok: true,
      email: "attributed@example.com",
      newsletter: "agentic",
      analytics: {
        utm_source: "linkedin",
        utm_medium: "social",
        utm_campaign: "launch",
        utm_content: "post",
        ref_host: "news.ycombinator.com",
        landing_path: "/room",
        signup_location: "terminal",
        distinct_id: "ph_visitor.1",
        issue: 4,
      },
    });
    expect(token).not.toContain("smuggled");
  });

  it("cooldown: a second signup for the same address and list within 10 minutes sends nothing", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
    vi.stubEnv("CONFIRM_SECRET", "s".repeat(32));
    vi.stubEnv("CONFIRM_FROM", "The Agentic Rewind <hello@mail.example>");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const first = await post({ ...valid, email: "cooldown@example.com" });
    const second = await post({ ...valid, email: "cooldown@example.com" });
    expect(first.status).toBe(200);
    // same answer, so the response does not reveal the address was just used
    const firstBody = await first.json();
    expect(await second.json()).toEqual(firstBody);
    // a cooldown repeat mints nothing either
    expect(firstBody.access).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    // another address is not affected
    await post({ ...valid, email: "other@example.com" });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("cooldown also covers MailerLite", async () => {
    vi.stubEnv("MAILERLITE_API_KEY", "ml_test");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchSpy);
    await post({ ...valid, email: "ml-cooldown@example.com", newsletters: ["react-native"] });
    await post({ ...valid, email: "ml-cooldown@example.com", newsletters: ["react-native"] });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("Resend without CONFIRM_SECRET never falls back to adding the contact", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await post(valid);
    expect((await response.json()).mode).toBe("mock");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("/api/confirm", () => {
  const secret = "c".repeat(32);
  function press(token: string, headers: Record<string, string> = {}) {
    // What the browser form sends: application/x-www-form-urlencoded.
    return confirmPost(
      new Request("http://localhost/api/confirm", { method: "POST", body: new URLSearchParams({ token }), headers }),
    );
  }

  beforeEach(() => {
    vi.stubEnv("CONFIRM_SECRET", secret);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
  });

  it("GET never confirms: it forwards to the pending page with the Confirm button", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const token = signConfirmToken(secret, "reader@example.com", "agentic");
    const response = await confirmGet(new Request(`http://localhost/api/confirm?token=${encodeURIComponent(token)}`));
    expect(response.status).toBe(303);
    // the token moves into the #fragment, which is never sent to the server
    expect(response.headers.get("location")).toBe(`https://example.test/confirmed/pending#token=${encodeURIComponent(token)}`);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await confirmGet(new Request("http://localhost/api/confirm"))).headers.get("location")).toBe(
      "https://example.test/confirmed/invalid",
    );
  });

  it("POST with a valid token adds the contact and lands on the confirmed page", async () => {
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const response = await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    expect(response.status).toBe(303);
    const location = response.headers.get("location") ?? "";
    expect(location.startsWith("https://example.test/confirmed/ok#access=")).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/contacts");
    expect(JSON.parse(String(init.body))).toMatchObject({
      email: "reader@example.com",
      segments: [{ id: "seg_1" }],
      properties: { unsubscribe_token: contactUnsubscribeToken(secret, "reader@example.com") },
    });
    expect(confirmed.captureNewsletterConfirmed).toHaveBeenCalledTimes(1);
    expect(confirmed.captureNewsletterConfirmed).toHaveBeenCalledWith({
      email: "reader@example.com",
      newsletter: "agentic",
      analytics: null,
    });
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledTimes(1);
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledWith({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: "prw_read",
      newsletter: "agentic",
      dedupe_key: "newsletter_confirmed:prw_read:agentic",
    });
    expect(JSON.stringify(rawlytics.sendRawlyticsWebhook.mock.calls)).not.toContain("@");
  });

  it("sends the same newsletter_confirmed dedupe_key on a repeat confirmation click", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const token = signConfirmToken(secret, "reader@example.com", "agentic");
    await press(token);
    await press(token);
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledTimes(2);
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ dedupe_key: "newsletter_confirmed:prw_read:agentic" }),
    );
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ dedupe_key: "newsletter_confirmed:prw_read:agentic" }),
    );
    expect(JSON.stringify(rawlytics.sendRawlyticsWebhook.mock.calls)).not.toContain("@");
  });

  it("keys newsletter_confirmed on the hashed subscriber and newsletter, not the PostHog id", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const token = signConfirmToken(secret, "reader@example.com", "agentic", Date.now(), undefined, {
      distinct_id: "ph_visitor.1",
    });
    await press(token);
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledWith({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: "ph_visitor.1",
      newsletter: "agentic",
      dedupe_key: "newsletter_confirmed:prw_read:agentic",
    });
    expect(JSON.stringify(rawlytics.sendRawlyticsWebhook.mock.calls)).not.toContain("reader@example.com");
  });

  it("builds the newsletter_confirmed visitor fallback and dedupe_key from the CONFIRM_SECRET-keyed id", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    confirmed.fallbackDistinctId.mockClear();
    await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    expect(confirmed.fallbackDistinctId).toHaveBeenCalled();
    for (const call of confirmed.fallbackDistinctId.mock.calls as unknown as [string, string][]) {
      expect(call[1]).toBe(secret);
    }
    const event = (rawlytics.sendRawlyticsWebhook.mock.calls as unknown as [Record<string, unknown>][])[0]?.[0] ?? {};
    expect(String(event.dedupe_key)).toBe("newsletter_confirmed:prw_read:agentic");
    expect(JSON.stringify(event)).not.toContain("reader@example.com");
  });

  it("uses a different newsletter_confirmed dedupe_key for each newsletter", async () => {
    vi.stubEnv("RESEND_REACT_NATIVE_SEGMENT_ID", "seg_rn");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    await press(signConfirmToken(secret, "reader@example.com", "react-native"));
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        newsletter: "agentic",
        dedupe_key: "newsletter_confirmed:prw_read:agentic",
      }),
    );
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        newsletter: "react-native",
        dedupe_key: "newsletter_confirmed:prw_read:react-native",
      }),
    );
  });

  it("still confirms when PostHog capture throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    confirmed.captureNewsletterConfirmed.mockRejectedValueOnce(new Error("posthog down"));
    const response = await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    expect(response.headers.get("location")?.startsWith("https://example.test/confirmed/ok#access=")).toBe(true);
  });

  it("POST mints a signed access token in the fragment once the link is used", async () => {
    vi.stubEnv("REWIND_LINK_SECRET", "a-long-shared-rewind-link-secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const response = await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    const access = decodeURIComponent((response.headers.get("location") ?? "").split("#access=")[1] ?? "");
    expect(checkAccess(access)).toMatchObject({ ok: true, signed: true });
    expect(access).not.toContain("reader");
  });

  it("POST with an expired token adds nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const old = signConfirmToken(secret, "reader@example.com", "agentic", Date.now() - 48 * 3600 * 1000);
    expect((await press(old)).headers.get("location")).toBe("https://example.test/confirmed/expired");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(confirmed.captureNewsletterConfirmed).not.toHaveBeenCalled();
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("POST with a forged or missing token adds nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect((await press("garbage")).headers.get("location")).toBe("https://example.test/confirmed/invalid");
    expect((await press(signConfirmToken("other-secret-other-secret-other!", "x@example.com", "agentic"))).headers.get("location")).toBe(
      "https://example.test/confirmed/invalid",
    );
    expect((await press("")).headers.get("location")).toBe("https://example.test/confirmed/invalid");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("POST rejects cross-site requests with a 403 and allows same-site ones", async () => {
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const token = signConfirmToken(secret, "reader@example.com", "agentic");
    expect((await press(token, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
    const ok = await press(token, { "sec-fetch-site": "same-origin" });
    expect(ok.headers.get("location")?.startsWith("https://example.test/confirmed/ok#access=")).toBe(true);
  });

  it("POST stops reading past 2 KB even without content-length", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await confirmPost(
      new Request("http://localhost/api/confirm", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: streamOf(`token=${"a".repeat(5000)}`),
        duplex: "half",
      } as RequestInit),
    );
    expect(response.headers.get("location")).toBe("https://example.test/confirmed/invalid");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("POST reports a provider failure on the error page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"message":"boom"}', { status: 500 })));
    const response = await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    expect(response.headers.get("location")).toBe("https://example.test/confirmed/error");
    expect(confirmed.captureNewsletterConfirmed).not.toHaveBeenCalled();
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("still confirms when the Rawlytics webhook throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    rawlytics.sendRawlyticsWebhook.mockRejectedValueOnce(new Error("rawlytics down"));
    const response = await press(signConfirmToken(secret, "reader@example.com", "agentic"));
    expect(response.headers.get("location")?.startsWith("https://example.test/confirmed/ok#access=")).toBe(true);
  });
});
