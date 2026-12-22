import { createHmac, timingSafeEqual } from "node:crypto";
import {
  hasSignupAnalytics,
  readSignupAnalytics,
  sanitizeAttribution,
  sanitizeDistinctId,
  sanitizeIssue,
  sanitizeSignupLocation,
  type SignupAnalytics,
} from "@/lib/attribution";
import type { NewsletterId } from "@/lib/newsletters";
import { isNewsletterId } from "@/lib/newsletters";

/** How long a confirmation link stays valid. */
export const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * The signed token also has to fit in the 2 KB confirm body (`token=` plus the
 * value). 1024 leaves room for the form encoding and rejects padded tokens.
 */
const TOKEN_MAX = 1024;

type Claims = {
  e: string;
  n: NewsletterId;
  x: number;
  us?: string;
  um?: string;
  uc?: string;
  ux?: string;
  rh?: string;
  lp?: string;
  loc?: string;
  d?: string;
  iss?: number;
};

export type TokenCheck =
  | { ok: true; email: string; newsletter: NewsletterId; analytics: SignupAnalytics | null }
  | { ok: false; reason: "invalid" | "expired" };

function b64(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function mac(secret: string, body: string): Buffer {
  return createHmac("sha256", secret).update(body).digest();
}

function compactAnalytics(analytics: SignupAnalytics | undefined): Partial<Claims> {
  if (!hasSignupAnalytics(analytics)) return {};
  const clean = sanitizeAttribution(analytics);
  const compact: Partial<Claims> = {};
  if (clean.utm_source) compact.us = clean.utm_source;
  if (clean.utm_medium) compact.um = clean.utm_medium;
  if (clean.utm_campaign) compact.uc = clean.utm_campaign;
  if (clean.utm_content) compact.ux = clean.utm_content;
  if (clean.ref_host) compact.rh = clean.ref_host;
  if (clean.landing_path) compact.lp = clean.landing_path;
  const location = sanitizeSignupLocation(analytics.signup_location);
  if (location) compact.loc = location;
  const distinctId = sanitizeDistinctId(analytics.distinct_id);
  if (distinctId) compact.d = distinctId;
  const issue = sanitizeIssue(analytics.issue);
  if (issue !== null) compact.iss = issue;
  return compact;
}

function signClaims(secret: string, claims: Claims): string {
  const body = b64(JSON.stringify(claims));
  return `${body}.${b64(mac(secret, body))}`;
}

/**
 * `<base64url claims>.<base64url HMAC-SHA256>`. Stateless: nothing is stored until the link is clicked.
 * Attribution is optional. Tokens that were signed before it existed still verify.
 * If the extra fields would push the token past TOKEN_MAX, they are dropped
 * (longest campaign fields first, the PostHog id last) so the link still works.
 */
export function signConfirmToken(
  secret: string,
  email: string,
  newsletter: NewsletterId,
  now: number = Date.now(),
  ttlMs: number = CONFIRM_TTL_MS,
  analytics?: SignupAnalytics,
): string {
  const core: Claims = { e: email, n: newsletter, x: now + ttlMs };
  const extra = compactAnalytics(analytics);
  const dropOrder = ["ux", "uc", "um", "us", "rh", "lp", "iss", "loc", "d"] as const;
  let claims: Claims = { ...core, ...extra };
  let token = signClaims(secret, claims);
  for (const key of dropOrder) {
    if (token.length <= TOKEN_MAX) break;
    if (!(key in claims)) continue;
    const next = { ...claims };
    delete next[key];
    claims = next;
    token = signClaims(secret, claims);
  }
  return token;
}

function readAnalytics(record: Record<string, unknown>): SignupAnalytics | null {
  const analytics = readSignupAnalytics({
    utm_source: record.us,
    utm_medium: record.um,
    utm_campaign: record.uc,
    utm_content: record.ux,
    ref_host: record.rh,
    landing_path: record.lp,
    signup_location: record.loc,
    distinct_id: record.d,
    issue: record.iss,
  });
  return hasSignupAnalytics(analytics) ? analytics : null;
}

export function verifyConfirmToken(secret: string, token: string, now: number = Date.now()): TokenCheck {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined || token.length > TOKEN_MAX) {
    return { ok: false, reason: "invalid" };
  }

  const expected = mac(secret, body);
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64url");
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: "invalid" };
  }

  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!claims || typeof claims !== "object") return { ok: false, reason: "invalid" };
  const record = claims as Record<string, unknown>;
  const { e, n, x } = record;
  if (typeof e !== "string" || typeof n !== "string" || !isNewsletterId(n) || typeof x !== "number") {
    return { ok: false, reason: "invalid" };
  }
  if (now > x) return { ok: false, reason: "expired" };
  return { ok: true, email: e, newsletter: n, analytics: readAnalytics(record) };
}
