import { createHmac, timingSafeEqual } from "node:crypto";
import { isUnsubscribeNewsletter, type UnsubscribeNewsletter } from "@/lib/subscribe/unsubscribe-copy";

export type { UnsubscribeNewsletter };

/** How long an emailed unsubscribe link stays valid. */
export const UNSUBSCRIBE_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** How long a feedback token stays valid after a successful unsubscribe. */
export const UNSUBSCRIBE_FEEDBACK_TTL_MS = 60 * 60 * 1000;

const TOKEN_MAX = 1024;

export type UnsubscribeTokenCheck =
  | { ok: true; email: string; newsletter: UnsubscribeNewsletter; kind: "contact" | "timed" }
  | { ok: false; reason: "invalid" | "expired" };

export type FeedbackTokenCheck =
  | { ok: true; email: string; newsletter: UnsubscribeNewsletter }
  | { ok: false; reason: "invalid" | "expired" };

type TimedClaims = {
  p: "unsubscribe" | "unsubscribe-feedback";
  e: string;
  n: UnsubscribeNewsletter;
  x: number;
};

function b64(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function mac(secret: string, body: string): Buffer {
  return createHmac("sha256", secret).update(body).digest();
}

function safeEqual(left: Buffer, right: Buffer): boolean {
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

function safeEqualText(left: string, right: string): boolean {
  return safeEqual(Buffer.from(left), Buffer.from(right));
}

/** Secret used to sign unsubscribe and feedback tokens. */
export function unsubscribeSecret(env: NodeJS.ProcessEnv = process.env): string | null {
  const secret =
    env.UNSUBSCRIBE_TOKEN_SECRET?.trim() ||
    env.SUBSCRIBE_TOKEN_SECRET?.trim() ||
    env.CONFIRM_SECRET?.trim() ||
    "";
  return secret || null;
}

/**
 * Deterministic per-contact token. Resend Automations and Broadcasts can store this
 * once as `unsubscribe_token` and reuse it in every email for that address.
 * HMAC-SHA256(secret, "unsubscribe:" + email.toLowerCase()).
 */
export function contactUnsubscribeToken(secret: string, email: string): string {
  return mac(secret, `unsubscribe:${email.trim().toLowerCase()}`).toString("base64url");
}

/** Optional newsletter-scoped contact token, accepted alongside the per-contact token. */
export function contactNewsletterUnsubscribeToken(
  secret: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
): string {
  return mac(secret, `unsubscribe:${newsletter}:${email.trim().toLowerCase()}`).toString("base64url");
}

function signClaims(secret: string, claims: TimedClaims): string {
  const body = b64(JSON.stringify(claims));
  return `${body}.${b64(mac(secret, body))}`;
}

function readTimedToken(secret: string, token: string, now: number): TimedClaims | { expired: true } | null {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined || token.length > TOKEN_MAX) return null;

  const expected = mac(secret, body);
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (!safeEqual(given, expected)) return null;

  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!claims || typeof claims !== "object") return null;
  const record = claims as Record<string, unknown>;
  const { p, e, n, x } = record;
  if (
    (p !== "unsubscribe" && p !== "unsubscribe-feedback") ||
    typeof e !== "string" ||
    typeof n !== "string" ||
    !isUnsubscribeNewsletter(n) ||
    typeof x !== "number"
  ) {
    return null;
  }
  if (now > x) return { expired: true };
  return { p, e, n, x };
}

/** Time-limited token for links emailed by `/api/unsubscribe/request-link`. */
export function signUnsubscribeLinkToken(
  secret: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
  now: number = Date.now(),
  ttlMs: number = UNSUBSCRIBE_LINK_TTL_MS,
): string {
  return signClaims(secret, {
    p: "unsubscribe",
    e: email.trim().toLowerCase(),
    n: newsletter,
    x: now + ttlMs,
  });
}

/** Short-lived token that authorises `/api/unsubscribe/feedback`. */
export function signFeedbackToken(
  secret: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
  now: number = Date.now(),
  ttlMs: number = UNSUBSCRIBE_FEEDBACK_TTL_MS,
): string {
  return signClaims(secret, {
    p: "unsubscribe-feedback",
    e: email.trim().toLowerCase(),
    n: newsletter,
    x: now + ttlMs,
  });
}

function matchesContactToken(
  secret: string,
  token: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
): boolean {
  const given = token.trim();
  if (!given || given.length > TOKEN_MAX) return false;
  const contact = contactUnsubscribeToken(secret, email);
  const scoped = contactNewsletterUnsubscribeToken(secret, email, newsletter);
  const allScoped = contactNewsletterUnsubscribeToken(secret, email, "all");
  return safeEqualText(given, contact) || safeEqualText(given, scoped) || safeEqualText(given, allScoped);
}

/**
 * Accepts a per-contact HMAC or a time-limited signed token. The email in the
 * query string must match the token. A GET of `/unsubscribe` only calls this;
 * it never unsubscribes.
 */
export function verifyUnsubscribeToken(
  secret: string,
  token: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
  now: number = Date.now(),
): UnsubscribeTokenCheck {
  const normalised = email.trim().toLowerCase();
  if (!secret || !token || !normalised) return { ok: false, reason: "invalid" };

  if (token.includes(".")) {
    const claims = readTimedToken(secret, token, now);
    if (!claims) return { ok: false, reason: "invalid" };
    if ("expired" in claims) return { ok: false, reason: "expired" };
    if (claims.p !== "unsubscribe") return { ok: false, reason: "invalid" };
    if (claims.e !== normalised) return { ok: false, reason: "invalid" };
    if (claims.n !== newsletter && claims.n !== "all") return { ok: false, reason: "invalid" };
    return { ok: true, email: normalised, newsletter, kind: "timed" };
  }

  if (!matchesContactToken(secret, token, normalised, newsletter)) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, email: normalised, newsletter, kind: "contact" };
}

export function verifyFeedbackToken(
  secret: string,
  token: string,
  email: string,
  newsletter: UnsubscribeNewsletter,
  now: number = Date.now(),
): FeedbackTokenCheck {
  const normalised = email.trim().toLowerCase();
  if (!secret || !token || !normalised) return { ok: false, reason: "invalid" };
  const claims = readTimedToken(secret, token, now);
  if (!claims) return { ok: false, reason: "invalid" };
  if ("expired" in claims) return { ok: false, reason: "expired" };
  if (claims.p !== "unsubscribe-feedback") return { ok: false, reason: "invalid" };
  if (claims.e !== normalised) return { ok: false, reason: "invalid" };
  if (claims.n !== newsletter && claims.n !== "all") return { ok: false, reason: "invalid" };
  return { ok: true, email: normalised, newsletter };
}
