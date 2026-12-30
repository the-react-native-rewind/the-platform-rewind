import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";

describe("rate limiter", () => {
  it("blocks after the max and recovers after the window", () => {
    const limiter = createRateLimiter({ windowMs: 1000, max: 2, maxKeys: 10 });
    expect(limiter.hit("a", 0)).toBe(false);
    expect(limiter.hit("a", 10)).toBe(false);
    expect(limiter.hit("a", 20)).toBe(true);
    expect(limiter.hit("b", 20)).toBe(false);
    expect(limiter.hit("a", 1100)).toBe(false);
  });

  it("evicts expired keys so memory does not grow", () => {
    const limiter = createRateLimiter({ windowMs: 1000, max: 5, maxKeys: 100 });
    for (let i = 0; i < 50; i++) limiter.hit(`ip-${i}`, i);
    expect(limiter.size()).toBe(50);
    limiter.hit("late", 5000);
    expect(limiter.size()).toBe(1);
  });

  it("never holds more than maxKeys clients", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 5, maxKeys: 20 });
    for (let i = 0; i < 500; i++) limiter.hit(`ip-${i}`, 1000 + i);
    expect(limiter.size()).toBeLessThanOrEqual(20);
  });
});

describe("clientKey", () => {
  it("prefers cf-connecting-ip, then x-real-ip, then the first x-forwarded-for entry, then local", () => {
    expect(clientKey(new Headers({ "cf-connecting-ip": "9.9.9.9", "x-real-ip": "1.1.1.1" }))).toBe("9.9.9.9");
    expect(clientKey(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientKey(new Headers({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientKey(new Headers())).toBe("local");
  });
});
