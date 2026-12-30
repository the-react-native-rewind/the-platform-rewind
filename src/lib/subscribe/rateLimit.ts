/**
 * Best-effort, per-instance rate limiter.
 *
 * A serverless platform runs many instances, each with its own memory, so this only
 * slows a client that keeps hitting the same warm instance. It is a guard, not a
 * guarantee. The real limit is a Vercel WAF rate-limit rule (see the README). What it
 * does guarantee is that its memory stays bounded: entries expire after the window and
 * the map never holds more than `maxKeys` clients.
 */
export type RateLimiter = {
  /** True when this request is over the limit. Counts the request when it is not. */
  hit(key: string, now?: number): boolean;
  size(): number;
};

export function createRateLimiter(options: { windowMs: number; max: number; maxKeys: number }): RateLimiter {
  const { windowMs, max, maxKeys } = options;
  // A Map keeps insertion order, so the first key is always the oldest one.
  const hits = new Map<string, number[]>();

  function evict(now: number) {
    for (const [key, stamps] of hits) {
      const last = stamps[stamps.length - 1] ?? 0;
      if (now - last >= windowMs) {
        hits.delete(key);
      } else {
        // Keys are re-inserted on every hit, so everything after this one is newer.
        break;
      }
    }
    while (hits.size > maxKeys) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return {
    hit(key, now = Date.now()) {
      evict(now);
      const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
      hits.delete(key);
      if (recent.length >= max) {
        hits.set(key, recent);
        evict(now);
        return true;
      }
      recent.push(now);
      hits.set(key, recent);
      evict(now);
      return false;
    },
    size: () => hits.size,
  };
}

/**
 * The client address. Cloudflare sets `cf-connecting-ip`. Vercel sets `x-real-ip`.
 * `x-forwarded-for` is the fallback, and only its first (client-most) entry is used.
 */
export function clientKey(headers: Headers): string {
  const cloudflare = headers.get("cf-connecting-ip")?.trim();
  if (cloudflare) return cloudflare.slice(0, 64);
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "local";
}

type RateLimitBinding = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

/**
 * Cloudflare rate-limit binding. Returns true when the caller is over the limit.
 * Missing bindings (Vercel, local preview) are a no-op so the in-memory limiter still runs.
 */
export async function hitCloudflareRateLimit(binding: string, key: string): Promise<boolean> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const limiter = (env as Record<string, RateLimitBinding | undefined>)[binding];
    if (!limiter || typeof limiter.limit !== "function") return false;
    const { success } = await limiter.limit({ key });
    return !success;
  } catch {
    return false;
  }
}
