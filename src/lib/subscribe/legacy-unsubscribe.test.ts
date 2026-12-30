import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isWellFormedContactToken,
  legacyContactTokenMatches,
  legacyEmailKey,
  sha256Hex,
  verifyUnsubscribeTokenWithLegacy,
} from "@/lib/subscribe/legacy-unsubscribe";
import { contactUnsubscribeToken } from "@/lib/subscribe/unsubscribe-token";

const NEW_SECRET = "n".repeat(32);
const EMAIL = "reader@example.com";
const LEGACY_TOKEN = contactUnsubscribeToken("o".repeat(32), EMAIL);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("legacy unsubscribe fallback", () => {
  it("accepts only 43-character base64url contact tokens", () => {
    expect(LEGACY_TOKEN).toHaveLength(43);
    expect(isWellFormedContactToken(LEGACY_TOKEN)).toBe(true);
    expect(isWellFormedContactToken("nope")).toBe(false);
    expect(isWellFormedContactToken(`${LEGACY_TOKEN}.sig`)).toBe(false);
  });

  it("stays off unless UNSUBSCRIBE_LEGACY_FALLBACK=1", async () => {
    const store = { get: vi.fn(async () => sha256Hex(LEGACY_TOKEN)) };
    await expect(
      legacyContactTokenMatches({ email: EMAIL, token: LEGACY_TOKEN, clientKey: "1.1.1.1", store }),
    ).resolves.toBe(false);
    expect(store.get).not.toHaveBeenCalled();
  });

  it("matches a snapshot hash and fails closed on lookup errors", async () => {
    vi.stubEnv("UNSUBSCRIBE_LEGACY_FALLBACK", "1");
    const store = {
      get: vi.fn(async (key: string) => (key === legacyEmailKey(EMAIL) ? sha256Hex(LEGACY_TOKEN) : null)),
    };
    await expect(
      legacyContactTokenMatches({
        email: EMAIL,
        token: LEGACY_TOKEN,
        clientKey: "10.0.0.1",
        store,
      }),
    ).resolves.toBe(true);

    const broken = {
      get: vi.fn(async () => {
        throw new Error("kv down");
      }),
    };
    await expect(
      legacyContactTokenMatches({
        email: EMAIL,
        token: LEGACY_TOKEN,
        clientKey: "10.0.0.2",
        store: broken,
      }),
    ).resolves.toBe(false);
  });

  it("does not use the snapshot for timed tokens or when HMAC already matches", async () => {
    vi.stubEnv("UNSUBSCRIBE_LEGACY_FALLBACK", "1");
    const store = { get: vi.fn(async () => sha256Hex(LEGACY_TOKEN)) };
    const current = contactUnsubscribeToken(NEW_SECRET, EMAIL);
    await expect(
      verifyUnsubscribeTokenWithLegacy({
        secret: NEW_SECRET,
        token: current,
        email: EMAIL,
        newsletter: "rnr",
        clientKey: "10.0.0.3",
        store,
      }),
    ).resolves.toMatchObject({ ok: true, kind: "contact" });
    expect(store.get).not.toHaveBeenCalled();

    await expect(
      verifyUnsubscribeTokenWithLegacy({
        secret: NEW_SECRET,
        token: "abc.def",
        email: EMAIL,
        newsletter: "rnr",
        clientKey: "10.0.0.4",
        store,
      }),
    ).resolves.toEqual({ ok: false, reason: "invalid" });
    expect(store.get).not.toHaveBeenCalled();
  });

  it("does not put missing client IPs in one shared lookup bucket", async () => {
    vi.stubEnv("UNSUBSCRIBE_LEGACY_FALLBACK", "1");
    const store = { get: vi.fn(async () => sha256Hex(LEGACY_TOKEN)) };
    for (let i = 0; i < 12; i++) {
      await expect(
        legacyContactTokenMatches({
          email: EMAIL,
          token: LEGACY_TOKEN,
          clientKey: "local",
          store,
        }),
      ).resolves.toBe(true);
    }
  });

  it("accepts a legacy contact token after HMAC fails when the flag and snapshot match", async () => {
    vi.stubEnv("UNSUBSCRIBE_LEGACY_FALLBACK", "1");
    const store = { get: vi.fn(async () => sha256Hex(LEGACY_TOKEN)) };
    await expect(
      verifyUnsubscribeTokenWithLegacy({
        secret: NEW_SECRET,
        token: LEGACY_TOKEN,
        email: EMAIL,
        newsletter: "arw",
        clientKey: "10.0.0.5",
        store,
      }),
    ).resolves.toMatchObject({ ok: true, email: EMAIL, kind: "contact" });
  });
});
