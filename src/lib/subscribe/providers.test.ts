import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmResendContact } from "@/lib/subscribe/providers";
import { contactUnsubscribeToken } from "@/lib/subscribe/unsubscribe-token";

const EMAIL = "reader@example.com";
const SECRET = "u".repeat(32);
const TOKEN = contactUnsubscribeToken(SECRET, EMAIL);

function jsonResponse(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status });
}

function stubResendEnv(secret: string | null = SECRET) {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("RESEND_AGENTIC_SEGMENT_ID", "seg_1");
  vi.stubEnv("CONFIRM_SECRET", "");
  vi.stubEnv("SUBSCRIBE_TOKEN_SECRET", "");
  vi.stubEnv("UNSUBSCRIBE_TOKEN_SECRET", secret ?? "");
}

beforeEach(() => {
  stubResendEnv();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("confirmResendContact unsubscribe_token", () => {
  it("stamps unsubscribe_token when creating a new Resend contact", async () => {
    const fetchSpy = vi.fn(async () => jsonResponse(201, { id: "con_1" }));
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/contacts");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      email: EMAIL,
      unsubscribed: false,
      segments: [{ id: "seg_1" }],
      properties: { unsubscribe_token: TOKEN },
    });
  });

  it("omits properties when no unsubscribe secret is configured", async () => {
    stubResendEnv(null);
    const fetchSpy = vi.fn(async () => jsonResponse(201, { id: "con_1" }));
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });

    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      email: EMAIL,
      unsubscribed: false,
      segments: [{ id: "seg_1" }],
    });
  });

  it("PATCHes unsubscribe_token onto an existing contact after a 409", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}` && init?.method === "GET") {
        return jsonResponse(200, { email: EMAIL, properties: {} });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}` && init?.method === "PATCH") {
        return jsonResponse(200);
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });

    const calls = fetchSpy.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => [init.method, url])).toEqual([
      ["POST", "https://api.resend.com/contacts"],
      ["POST", `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`],
      ["GET", `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}`],
      ["PATCH", `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}`],
    ]);
    expect(JSON.parse(String(calls[3][1].body))).toEqual({
      properties: { unsubscribe_token: TOKEN },
    });
  });

  it("still confirms an existing contact when the unsubscribe_token PATCH fails", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      if (init?.method === "GET") {
        return jsonResponse(200, { email: EMAIL, properties: {} });
      }
      if (init?.method === "PATCH") {
        return jsonResponse(500, { message: "could not update properties" });
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });
    expect(console.warn).toHaveBeenCalledWith(
      "[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact",
    );
  });

  it("still confirms an existing contact when the unsubscribe_token PATCH throws", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      if (init?.method === "GET") {
        return jsonResponse(200, { email: EMAIL, properties: {} });
      }
      if (init?.method === "PATCH") {
        throw new Error("network down");
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });
    expect(console.warn).toHaveBeenCalledWith(
      "[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact",
    );
  });

  it("skips the PATCH when a 409 contact has no unsubscribe secret", async () => {
    stubResendEnv(null);
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("keeps an existing non-empty unsubscribe_token on an existing contact", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}` && init?.method === "GET") {
        return jsonResponse(200, { properties: { unsubscribe_token: "legacy-token-already-stored-value-xx" } });
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });
    const methods = (fetchSpy.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => init.method);
    expect(methods).toEqual(["POST", "POST", "GET"]);
  });

  it("skips the PATCH when the existing-contact lookup fails", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.resend.com/contacts" && init?.method === "POST") {
        return jsonResponse(409, { message: "Contact already exists" });
      }
      if (url === `https://api.resend.com/contacts/${encodeURIComponent(EMAIL)}/segments/seg_1`) {
        return jsonResponse(200);
      }
      if (init?.method === "GET") {
        return jsonResponse(500, { message: "lookup failed" });
      }
      return jsonResponse(500, { message: `unexpected ${init?.method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchSpy);

    await expect(confirmResendContact("agentic", EMAIL)).resolves.toEqual({ configured: true, ok: true });
    expect(console.warn).toHaveBeenCalledWith(
      "[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact",
    );
    const methods = (fetchSpy.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => init.method);
    expect(methods).toEqual(["POST", "POST", "GET"]);
  });
});
