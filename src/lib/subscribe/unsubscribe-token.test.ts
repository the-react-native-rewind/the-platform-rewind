import { describe, expect, it } from "vitest";
import {
  contactNewsletterUnsubscribeToken,
  contactUnsubscribeToken,
  signFeedbackToken,
  signUnsubscribeLinkToken,
  UNSUBSCRIBE_FEEDBACK_TTL_MS,
  UNSUBSCRIBE_LINK_TTL_MS,
  verifyFeedbackToken,
  verifyUnsubscribeToken,
} from "@/lib/subscribe/unsubscribe-token";

const SECRET = "test-secret-with-enough-length";
const T0 = 1_800_000_000_000;

describe("unsubscribe tokens", () => {
  it("accepts a deterministic per-contact HMAC", () => {
    const token = contactUnsubscribeToken(SECRET, "Reader@Example.com");
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "rnr", T0)).toEqual({
      ok: true,
      email: "reader@example.com",
      newsletter: "rnr",
      kind: "contact",
    });
  });

  it("accepts a newsletter-scoped contact HMAC", () => {
    const token = contactNewsletterUnsubscribeToken(SECRET, "reader@example.com", "arw");
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "arw", T0).ok).toBe(true);
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "rnr", T0)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("round-trips a time-limited link token and expires it", () => {
    const token = signUnsubscribeLinkToken(SECRET, "reader@example.com", "rnr", T0);
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "rnr", T0 + 1000)).toMatchObject({
      ok: true,
      kind: "timed",
    });
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "rnr", T0 + UNSUBSCRIBE_LINK_TTL_MS).ok).toBe(
      true,
    );
    expect(verifyUnsubscribeToken(SECRET, token, "reader@example.com", "rnr", T0 + UNSUBSCRIBE_LINK_TTL_MS + 1)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("rejects a token for a different email", () => {
    const token = contactUnsubscribeToken(SECRET, "reader@example.com");
    expect(verifyUnsubscribeToken(SECRET, token, "other@example.com", "rnr", T0)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("rejects a tampered timed token", () => {
    const token = signUnsubscribeLinkToken(SECRET, "reader@example.com", "rnr", T0);
    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ p: "unsubscribe", e: "victim@example.com", n: "rnr", x: T0 + 10 ** 12 }),
    ).toString("base64url");
    expect(verifyUnsubscribeToken(SECRET, `${forged}.${signature}`, "victim@example.com", "rnr", T0)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("round-trips a feedback token and rejects an unsubscribe token in its place", () => {
    const feedback = signFeedbackToken(SECRET, "reader@example.com", "all", T0);
    expect(verifyFeedbackToken(SECRET, feedback, "reader@example.com", "all", T0 + 1000)).toEqual({
      ok: true,
      email: "reader@example.com",
      newsletter: "all",
    });
    expect(verifyFeedbackToken(SECRET, feedback, "reader@example.com", "all", T0 + UNSUBSCRIBE_FEEDBACK_TTL_MS + 1)).toEqual(
      { ok: false, reason: "expired" },
    );
    const link = signUnsubscribeLinkToken(SECRET, "reader@example.com", "all", T0);
    expect(verifyFeedbackToken(SECRET, link, "reader@example.com", "all", T0)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
