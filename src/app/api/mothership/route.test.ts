import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The model, mocked: every test can see whether the route reached it.
const { streamText } = vi.hoisted(() => ({
  streamText: vi.fn(() => ({
    textStream: (async function* () {
      yield "From the model.";
    })(),
  })),
}));
vi.mock("ai", () => ({ streamText }));
import { POST as access } from "@/app/api/access/route";
import { POST as chat } from "@/app/api/mothership/route";
import { UNSIGNED_ACCESS } from "@/lib/rewind/access";
import { signRewindToken } from "@/lib/rewind/token";

const SECRET = "a-long-shared-rewind-link-secret";
let ip = 0;

function request(path: string, body: unknown, headers: Record<string, string> = {}) {
  ip += 1;
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.9.0.${ip}`, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const hello = [{ role: "user", content: "hello" }];

beforeEach(() => {
  streamText.mockClear();
  vi.stubEnv("REWIND_ACCESS_SECRET", "");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("DEPLOY_ENV", "");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  vi.stubEnv("VERCEL_OIDC_TOKEN", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("REWIND_LINK_SECRET", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/mothership", () => {
  it("answers a pending signup (no access token) from the script, never the model", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "key");
    const response = await chat(request("/api/mothership", { messages: hello }));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-mothership")).toBe("script");
    expect(streamText).not.toHaveBeenCalled();
  });

  it("answers from the script when no model is configured", async () => {
    const response = await chat(request("/api/mothership", { access: UNSIGNED_ACCESS, messages: hello }));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-mothership")).toBe("script");
    expect(await response.text()).toContain("Cadet");
  });

  it("production: an unsigned, forged or link token never reaches the model", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("AI_GATEWAY_API_KEY", "key");
    // Unsigned preview token with no secret configured.
    let response = await chat(request("/api/mothership", { access: UNSIGNED_ACCESS, messages: hello }));
    expect(response.headers.get("x-mothership")).toBe("script");
    // With the secret set: unsigned, forged with another secret, tampered, and a link token.
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    const good = signRewindToken(SECRET, "access", "site", ["agentic"]);
    const [, sig] = good.split(".");
    const tampered = `${Buffer.from(JSON.stringify({ k: "access", s: "site", l: ["agentic"], x: 9e15, i: "me" })).toString("base64url")}.${sig}`;
    for (const access of [
      UNSIGNED_ACCESS,
      signRewindToken("some-other-secret-of-length", "access", "site", ["agentic"]),
      tampered,
      signRewindToken(SECRET, "link", "trnr", ["react-native"]),
    ]) {
      response = await chat(request("/api/mothership", { access, messages: hello }));
      expect(response.status).toBe(200);
      expect(response.headers.get("x-mothership")).toBe("script");
    }
    expect(streamText).not.toHaveBeenCalled();
  });

  it("labels an empty model stream as script and logs a warning", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "key");
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    streamText.mockReturnValueOnce({
      textStream: (async function* () {
        // The model spent its budget without content.
      })(),
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const token = signRewindToken(SECRET, "access", "site", ["agentic"]);
    const response = await chat(request("/api/mothership", { access: token, messages: hello }));
    expect(response.headers.get("x-mothership")).toBe("script");
    expect(await response.text()).toContain("Cadet");
    expect(warn).toHaveBeenCalledWith("[mothership] model stream yielded no text");
    warn.mockRestore();
  });

  it("production: a signed access token reaches the model", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("AI_GATEWAY_API_KEY", "key");
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    const token = signRewindToken(SECRET, "access", "site", ["agentic"]);
    const response = await chat(request("/api/mothership", { access: token, messages: hello }));
    expect(response.headers.get("x-mothership")).toBe("model");
    expect(await response.text()).toBe("From the model.");
    expect(streamText).toHaveBeenCalledTimes(1);
  });

  it("uses the OIDC header Vercel adds, and nothing else, as gateway credentials", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    const token = signRewindToken(SECRET, "access", "site", ["agentic"]);
    const plain = await chat(request("/api/mothership", { access: token, messages: hello }));
    expect(plain.headers.get("x-mothership")).toBe("script");
    const oidc = await chat(request("/api/mothership", { access: token, messages: hello }, { "x-vercel-oidc-token": "oidc" }));
    expect(oidc.headers.get("x-mothership")).toBe("model");
  });

  it("rejects cross-site posts, bad history and big bodies", async () => {
    expect((await chat(request("/api/mothership", { access: UNSIGNED_ACCESS, messages: hello }, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await chat(request("/api/mothership", { access: UNSIGNED_ACCESS, messages: [{ role: "system", content: "x" }] }))).status).toBe(400);
    expect((await chat(request("/api/mothership", { access: UNSIGNED_ACCESS, messages: [{ role: "user", content: "x".repeat(9000) }] }))).status).toBe(413);
  });

  it("caps one session at 60 messages a day", async () => {
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    const token = signRewindToken(SECRET, "access", "site", ["agentic"]);
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await chat(request("/api/mothership", { access: token, messages: hello }))).status;
    expect(last).toBe(429);
  });
});

describe("POST /api/access", () => {
  it("is off until the shared secret is set", async () => {
    const response = await access(request("/api/access", { link: "anything" }));
    expect(response.status).toBe(503);
  });

  it("swaps a signed TRNR link for an access token", async () => {
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    const link = signRewindToken(SECRET, "link", "trnr", ["react-native"]);
    const response = await access(request("/api/access", { link }));
    const body = (await response.json()) as { ok: boolean; access: string; source: string };
    expect(response.status).toBe(200);
    expect(body.source).toBe("trnr");
    const followUp = await chat(request("/api/mothership", { access: body.access, messages: hello }));
    expect(followUp.status).toBe(200);
  });

  it("never trusts an unsigned flag or an access token used as a link", async () => {
    vi.stubEnv("REWIND_LINK_SECRET", SECRET);
    expect((await access(request("/api/access", { link: "subscribed=1" }))).status).toBe(400);
    const accessToken = signRewindToken(SECRET, "access", "site", ["agentic"]);
    expect((await access(request("/api/access", { link: accessToken }))).status).toBe(400);
  });
});
