import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signup } from "./api";
import { hudSignupLabel, hudSignupState, initialLists, NEWSLETTER_OPTIONS, validateQuickSignup } from "./quickSignup";

const nobody = { lists: [] as string[], signedUp: false, access: null };

describe("the HUD Subscribe button", () => {
  it("is a bright Subscribe for someone new, quieter once they are known", () => {
    expect(hudSignupLabel(hudSignupState(nobody))).toBe("Subscribe");
    expect(hudSignupState({ ...nobody, lists: ["agentic"] })).toBe("partial");
    expect(hudSignupState({ ...nobody, signedUp: true })).toBe("partial");
    expect(hudSignupState({ ...nobody, access: "token" })).toBe("partial");
    expect(hudSignupLabel(hudSignupState({ ...nobody, lists: ["agentic"] }))).toBe("Newsletters");
    expect(hudSignupLabel(hudSignupState({ ...nobody, lists: ["react-native", "agentic"] }))).toBe("Subscribed");
  });

  it("ticks both newsletters for someone new, like the terminal, and only the missing one otherwise", () => {
    expect(initialLists(nobody)).toEqual(["react-native", "agentic"]);
    expect(initialLists({ ...nobody, lists: ["react-native"] })).toEqual(["agentic"]);
    expect(initialLists({ ...nobody, lists: ["react-native", "agentic"] })).toEqual(["react-native", "agentic"]);
  });

  it("offers the same two newsletters as the terminal", () => {
    const terminal = readFileSync(new URL("./Terminal.tsx", import.meta.url), "utf8");
    expect(terminal).toContain("const LISTS = NEWSLETTER_OPTIONS");
    expect(NEWSLETTER_OPTIONS.map((option) => option.id)).toEqual(["react-native", "agentic"]);
  });
});

describe("the fast signup form", () => {
  it("checks the email and the boxes before sending anything", () => {
    expect(validateQuickSignup("", ["agentic"])).toMatch(/enter your email/i);
    expect(validateQuickSignup("not-an-email", ["agentic"])).toMatch(/does not look right/i);
    expect(validateQuickSignup("a@b", ["agentic"])).toMatch(/does not look right/i);
    expect(validateQuickSignup("cadet@example.com", [])).toMatch(/pick at least one/i);
    expect(validateQuickSignup("  cadet@example.com ", ["agentic"])).toBeNull();
  });

  it("puts the honeypot field on the form and pauses the room while it is open", () => {
    const form = readFileSync(new URL("./QuickSignup.tsx", import.meta.url), "utf8");
    expect(form).toContain('name="hp_field"');
    expect(form).toContain('signup(email.trim(), lists, honeypot, "quick")');
    const game = readFileSync(new URL("./Game.tsx", import.meta.url), "utf8");
    // the keyboard handler bails out before the engine while the form is open
    expect(game.indexOf("if (quick) {")).toBeGreaterThan(-1);
    expect(game.indexOf("if (quick) {")).toBeLessThan(game.indexOf("engine.keyDown(event.key)"));
    expect(game).toContain("engineRef.current?.releaseInput()");
  });
});

describe("signup() against /api/subscribe", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts the email, the lists and the honeypot, and reports the double opt-in lines", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ ok: true, lines: ["Almost in.", "Check your inbox and confirm The Agentic Rewind."], results: [{ id: "agentic", ok: true }], access: null, pending: true }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await signup("cadet@example.com", ["agentic"], "");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/subscribe");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ email: "cadet@example.com", newsletters: ["agentic"], hp_field: "" });
    expect(result).toMatchObject({ ok: true, pending: true, lists: ["agentic"] });
    expect(result.ok && result.lines.join(" ")).toMatch(/check your inbox/i);
  });

  it("passes the server's error through (validation and rate limits stay on the server)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: false, error: "Slow down a moment and try again." }, { status: 429 })));
    expect(await signup("cadet@example.com", ["agentic"], "")).toEqual({ ok: false, error: "Slow down a moment and try again." });
  });
});

describe("test hooks", () => {
  it("only installs window.__tpr* hooks outside production builds", () => {
    const game = readFileSync(new URL("./Game.tsx", import.meta.url), "utf8");
    const guard = 'if (process.env.NODE_ENV !== "production") {';
    for (const name of ["__tprMoonGlitch", "__tprPlayer", "__tprToScreen"]) {
      const at = game.indexOf(`hooks.${name} =`);
      expect(at).toBeGreaterThan(-1);
      expect(game.lastIndexOf(guard, at)).toBeGreaterThan(-1);
      expect(at - game.lastIndexOf(guard, at)).toBeLessThan(600);
    }
  });
});
