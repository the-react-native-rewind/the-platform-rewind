import { describe, expect, it } from "vitest";
import { inspectUnsubscribeRequest, unsubscribePreviewAllowed } from "@/lib/subscribe/unsubscribe";
import { contactUnsubscribeToken } from "@/lib/subscribe/unsubscribe-token";

const SECRET = "test-secret-with-enough-length";

describe("inspectUnsubscribeRequest", () => {
  it("defaults newsletter to rnr and source to unknown", async () => {
    const state = await inspectUnsubscribeRequest({}, { CONFIRM_SECRET: SECRET, NODE_ENV: "production", VERCEL_ENV: "production" });
    expect(state).toMatchObject({ screen: "request", newsletter: "rnr", source: "unknown", reason: "missing" });
  });

  it("shows confirm for a valid contact token and never needs a live Resend call", async () => {
    const email = "reader@example.com";
    const token = contactUnsubscribeToken(SECRET, email);
    const state = await inspectUnsubscribeRequest(
      { n: "arw", e: email, t: token, s: "broadcast" },
      { CONFIRM_SECRET: SECRET, NODE_ENV: "production", VERCEL_ENV: "production" },
    );
    expect(state).toEqual({
      screen: "confirm",
      email,
      newsletter: "arw",
      token,
      source: "broadcast",
      preview: false,
    });
  });

  it("falls back to the request-link form for a bad token, keeping the email", async () => {
    const state = await inspectUnsubscribeRequest(
      { e: "reader@example.com", t: "nope" },
      { CONFIRM_SECRET: SECRET, NODE_ENV: "production", VERCEL_ENV: "production" },
    );
    expect(state).toMatchObject({ screen: "request", email: "reader@example.com", reason: "invalid" });
  });

  it("allows preview screens off production", async () => {
    expect(unsubscribePreviewAllowed({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(true);
    expect(unsubscribePreviewAllowed({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe(false);
    const confirm = await inspectUnsubscribeRequest(
      { preview: "confirm" },
      { VERCEL_ENV: "preview", NODE_ENV: "production" },
    );
    const feedback = await inspectUnsubscribeRequest(
      { preview: "feedback", n: "all" },
      { VERCEL_ENV: "preview", NODE_ENV: "production" },
    );
    expect(confirm).toMatchObject({ screen: "confirm", preview: true, email: "reader@example.com" });
    expect(feedback).toMatchObject({ screen: "feedback", preview: true, newsletter: "all" });
  });

  it("ignores preview on production", async () => {
    const state = await inspectUnsubscribeRequest(
      { preview: "feedback" },
      { CONFIRM_SECRET: SECRET, NODE_ENV: "production", VERCEL_ENV: "production" },
    );
    expect(state.screen).toBe("request");
  });
});
