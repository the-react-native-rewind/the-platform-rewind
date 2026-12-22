import { describe, expect, it } from "vitest";
import { CONFIRM_TTL_MS, signConfirmToken, verifyConfirmToken } from "@/lib/subscribe/confirm";

const SECRET = "test-secret-with-enough-length";
const T0 = 1_800_000_000_000;

describe("confirm token", () => {
  it("round-trips a valid token", () => {
    const token = signConfirmToken(SECRET, "a@example.com", "agentic", T0);
    expect(verifyConfirmToken(SECRET, token, T0 + 1000)).toEqual({
      ok: true,
      email: "a@example.com",
      newsletter: "agentic",
      analytics: null,
    });
  });

  it("is valid right up to the expiry and expired after it", () => {
    const token = signConfirmToken(SECRET, "a@example.com", "react-native", T0);
    expect(verifyConfirmToken(SECRET, token, T0 + CONFIRM_TTL_MS).ok).toBe(true);
    expect(verifyConfirmToken(SECRET, token, T0 + CONFIRM_TTL_MS + 1)).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a token signed with another secret", () => {
    const token = signConfirmToken("another-secret-entirely", "a@example.com", "agentic", T0);
    expect(verifyConfirmToken(SECRET, token, T0)).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects a tampered payload", () => {
    const token = signConfirmToken(SECRET, "a@example.com", "agentic", T0);
    const [, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ e: "victim@example.com", n: "agentic", x: T0 + 10 ** 12 })).toString("base64url");
    expect(verifyConfirmToken(SECRET, `${forged}.${signature}`, T0)).toEqual({ ok: false, reason: "invalid" });
  });

  it("carries attribution through the token and still accepts a token without it", () => {
    const analytics = {
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "launch",
      utm_content: "post",
      ref_host: "news.ycombinator.com",
      landing_path: "/room",
      signup_location: "terminal" as const,
      distinct_id: "ph_visitor.1",
      issue: 4,
    };
    const token = signConfirmToken(SECRET, "a@example.com", "react-native", T0, CONFIRM_TTL_MS, analytics);
    expect(token.length).toBeLessThanOrEqual(1024);
    expect(verifyConfirmToken(SECRET, token, T0)).toEqual({
      ok: true,
      email: "a@example.com",
      newsletter: "react-native",
      analytics,
    });
  });

  it("drops extra claims rather than minting a token the confirm route would reject", () => {
    const analytics = {
      utm_source: "s".repeat(100),
      utm_medium: "m".repeat(100),
      utm_campaign: "c".repeat(100),
      utm_content: "x".repeat(100),
      ref_host: `${"h".repeat(90)}.example`,
      landing_path: `/${"p".repeat(80)}`,
      signup_location: "cabinet" as const,
      distinct_id: `ph_${"d".repeat(180)}`,
      issue: 61,
    };
    const token = signConfirmToken(SECRET, "reader@example.com", "agentic", T0, CONFIRM_TTL_MS, analytics);
    expect(token.length).toBeLessThanOrEqual(1024);
    const checked = verifyConfirmToken(SECRET, token, T0);
    expect(checked).toMatchObject({
      ok: true,
      email: "reader@example.com",
      newsletter: "agentic",
      analytics: { distinct_id: analytics.distinct_id, signup_location: "cabinet" },
    });
  });

  it("rejects malformed tokens", () => {
    for (const bad of ["", "abc", "a.b.c", "....", `${"x".repeat(2000)}.y`]) {
      expect(verifyConfirmToken(SECRET, bad, T0)).toEqual({ ok: false, reason: "invalid" });
    }
  });
});
