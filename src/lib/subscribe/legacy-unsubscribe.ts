import { createHash, timingSafeEqual } from "node:crypto";
import { createRateLimiter } from "@/lib/subscribe/rateLimit";
import {
  verifyUnsubscribeToken,
  type UnsubscribeNewsletter,
  type UnsubscribeTokenCheck,
} from "@/lib/subscribe/unsubscribe-token";

const CONTACT_TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Soft abuse cap only. A 256-bit contact token cannot be guessed. */
const lookupLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 300, maxKeys: 5000 });

function lookupBucket(clientKey: string): string | null {
  const key = clientKey.trim();
  if (!key || key === "local") return null;
  return `legacy:${key}`;
}

export type LegacyTokenStore = {
  get: (key: string) => Promise<string | null>;
};

export function legacyFallbackEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.UNSUBSCRIBE_LEGACY_FALLBACK?.trim() === "1";
}

export function isWellFormedContactToken(token: string): boolean {
  return CONTACT_TOKEN.test(token.trim());
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function legacyEmailKey(email: string): string {
  return sha256Hex(email.trim().toLowerCase());
}

function safeEqualHex(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function getLegacyTokenStore(): Promise<LegacyTokenStore | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const kv = (env as { LEGACY_UNSUBSCRIBE_TOKENS?: LegacyTokenStore }).LEGACY_UNSUBSCRIBE_TOKENS;
    return kv && typeof kv.get === "function" ? kv : null;
  } catch {
    return null;
  }
}

/**
 * Accepts a legacy per-contact token only when the flag is on, the token is
 * well-formed, and the KV snapshot matches. A missing client IP skips the
 * shared lookup bucket. Lookup errors fail closed.
 */
export async function legacyContactTokenMatches(options: {
  email: string;
  token: string;
  clientKey: string;
  env?: NodeJS.ProcessEnv;
  store?: LegacyTokenStore | null;
}): Promise<boolean> {
  const env = options.env ?? process.env;
  if (!legacyFallbackEnabled(env)) return false;
  const token = options.token.trim();
  if (!isWellFormedContactToken(token)) return false;
  const bucket = lookupBucket(options.clientKey);
  if (bucket && lookupLimiter.hit(bucket)) return false;

  try {
    const store = options.store === undefined ? await getLegacyTokenStore() : options.store;
    if (!store) return false;
    const stored = await store.get(legacyEmailKey(options.email));
    if (!stored) return false;
    return safeEqualHex(stored.trim().toLowerCase(), sha256Hex(token));
  } catch {
    return false;
  }
}

/** HMAC first. Legacy KV snapshot only after a failed per-contact token. */
export async function verifyUnsubscribeTokenWithLegacy(options: {
  secret: string;
  token: string;
  email: string;
  newsletter: UnsubscribeNewsletter;
  clientKey: string;
  now?: number;
  env?: NodeJS.ProcessEnv;
  store?: LegacyTokenStore | null;
}): Promise<UnsubscribeTokenCheck> {
  const checked = verifyUnsubscribeToken(
    options.secret,
    options.token,
    options.email,
    options.newsletter,
    options.now,
  );
  if (checked.ok || options.token.includes(".")) return checked;
  const matched = await legacyContactTokenMatches({
    email: options.email,
    token: options.token,
    clientKey: options.clientKey,
    env: options.env,
    store: options.store,
  });
  if (!matched) return checked;
  return {
    ok: true,
    email: options.email.trim().toLowerCase(),
    newsletter: options.newsletter,
    kind: "contact",
  };
}
