import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skipsIntro } from "@/game/arrival";
import {
  CHAR_MS,
  CLEAR_MS,
  clearSchedule,
  GOODBYE_LINES,
  GOODBYE_TEXT,
  HOLD_MS,
  inboxFor,
  MESSAGE_LENGTH,
  PAUSE_MS,
  STILL_MS,
  TOTAL_MS,
  TYPED_MS,
  typedCount,
  typedLines,
  TYPE_START_MS,
} from "@/game/goodbye";

const src = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
describe("goodbye: the message", () => {
  it("says what to do next: open the email and click the confirmation link", () => {
    expect(GOODBYE_TEXT).toBe("Transmission received. Check your inbox and click the confirmation link to lock in your signal. Talk soon, human.");
    expect(GOODBYE_LINES.length).toBe(3);
    expect(GOODBYE_TEXT.length).toBeLessThan(130);
    expect(MESSAGE_LENGTH).toBe(GOODBYE_LINES.join("").length);
  });

  it("types out one character at a time, line by line, ending on the full message", () => {
    expect(typedLines(0)).toEqual(["", "", ""]);
    expect(typedLines(5)).toEqual(["Trans", "", ""]);
    const first = GOODBYE_LINES[0]?.length ?? 0;
    expect(typedLines(first + 3)).toEqual([GOODBYE_LINES[0], "Che", ""]);
    expect(typedLines(MESSAGE_LENGTH)).toEqual([...GOODBYE_LINES]);
    let last = 0;
    for (let t = 0; t < 9000; t += 20) {
      const count = typedCount(t, 1000);
      expect(count - last).toBeLessThanOrEqual(1);
      expect(count).toBeGreaterThanOrEqual(last);
      last = count;
    }
    expect(typedCount(0, 1000)).toBe(0);
    expect(typedCount(1e6, 1000)).toBe(MESSAGE_LENGTH);
  });
});

describe("goodbye: the timing", () => {
  it("clears the letters in 3 to 4 s, waits a second on the empty screen, then types", () => {
    expect(CLEAR_MS).toBeGreaterThanOrEqual(3000);
    expect(CLEAR_MS).toBeLessThanOrEqual(4000);
    expect(PAUSE_MS).toBe(1000);
    expect(TYPE_START_MS).toBe(CLEAR_MS + PAUSE_MS);
    expect(TYPED_MS).toBe(TYPE_START_MS + MESSAGE_LENGTH * CHAR_MS);
    expect(TOTAL_MS).toBe(TYPED_MS + HOLD_MS);
  });

  it("holds the finished message (and its buttons) for about 6 s", () => {
    expect(HOLD_MS).toBeGreaterThanOrEqual(12000);
    expect(STILL_MS).toBeGreaterThanOrEqual(HOLD_MS);
  });

  it("takes the letters away one by one in a random order, steadily, all within the clearing", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const { letters, boxes } = clearSchedule(400, 30, rand);
    expect(letters).toHaveLength(400);
    expect(boxes).toHaveLength(30);
    for (const t of [...letters, ...boxes]) {
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(CLEAR_MS);
    }
    // random: not in reading order
    const inOrder = letters.every((t, i) => i === 0 || t >= letters[i - 1]!);
    expect(inOrder).toBe(false);
    // steady: every tenth of the clearing takes about a tenth of the letters
    for (let k = 0; k < 10; k += 1) {
      const n = letters.filter((t) => t >= (k * CLEAR_MS) / 10 && t < ((k + 1) * CLEAR_MS) / 10).length;
      expect(n).toBeGreaterThanOrEqual(36);
      expect(n).toBeLessThanOrEqual(44);
    }
    // the boxes go in the second half
    expect(Math.min(...boxes)).toBeGreaterThanOrEqual(CLEAR_MS * 0.45);
    expect(clearSchedule(0, 0)).toEqual({ letters: [], boxes: [] });
  });
});

describe("goodbye: open my inbox", () => {
  it("opens the provider's web mail searched for rewind", () => {
    expect(inboxFor("ana@gmail.com")).toEqual({ provider: "Gmail", url: "https://mail.google.com/mail/u/0/#search/rewind" });
    expect(inboxFor("Ana@GoogleMail.com")?.url).toBe("https://mail.google.com/mail/u/0/#search/rewind");
    for (const email of ["a@outlook.com", "a@hotmail.com", "a@live.com", "a@msn.com", "a@hotmail.co.uk", "a@outlook.es", "a@live.com.mx"]) {
      expect(inboxFor(email), email).toEqual({ provider: "Outlook", url: "https://outlook.live.com/mail/0/search?q=rewind" });
    }
    for (const email of ["a@yahoo.com", "a@yahoo.es", "a@yahoo.co.uk", "a@ymail.com", "a@rocketmail.com"]) {
      expect(inboxFor(email), email).toEqual({ provider: "Yahoo Mail", url: "https://mail.yahoo.com/d/search/keyword=rewind" });
    }
    for (const email of ["a@icloud.com", "a@me.com", "a@mac.com"]) {
      expect(inboxFor(email), email).toEqual({ provider: "iCloud Mail", url: "https://www.icloud.com/mail" });
    }
    for (const email of ["a@proton.me", "a@protonmail.com", "a@pm.me"]) {
      expect(inboxFor(email), email).toEqual({ provider: "Proton Mail", url: "https://mail.proton.me/u/0/all-mail#keyword=rewind" });
    }
  });

  it("shows no button for any other domain, or a broken address", () => {
    for (const email of ["a@company.dev", "a@gmail.co", "a@outlook.company.com", "a@liveperson.com", "a@notyahoo.com", "nope", "a@", ""]) {
      expect(inboxFor(email), email).toBeNull();
    }
  });

  it("every link is https", () => {
    for (const email of ["a@gmail.com", "a@outlook.com", "a@yahoo.com", "a@icloud.com", "a@proton.me"]) {
      expect(inboxFor(email)?.url).toMatch(/^https:\/\//);
    }
  });
});

describe("goodbye: wiring", () => {
  const terminal = src("./Terminal.tsx");
  const css = src("../app/globals.css");
  const goodbye = src("./Goodbye.tsx");

  it("ends the terminal after a successful signup instead of opening the chat", () => {
    const onSignup = terminal.slice(terminal.indexOf("async function onSignup"), terminal.indexOf("async function onSend"));
    expect(onSignup).toContain('setStage("bye")');
    expect(onSignup).not.toContain('setStage("chat")');
    expect(terminal).toMatch(/stage === "bye" && <Goodbye still=\{still\} email=\{email\} onDone=\{leave\}/);
  });

  it("keeps the honeypot, the API call and the shard", () => {
    expect(terminal).toContain('signup(email, lists, honeypot, "terminal")');
    expect(terminal).toContain("addShard(1)");
  });

  it("can be skipped by Escape, a key, a tap or the button, and respects reduced motion", () => {
    expect(goodbye).toContain('addEventListener("keydown"');
    expect(goodbye).toContain('event.key === "Escape"');
    expect(goodbye).toContain("onPointerDown={finish}");
    expect(goodbye).toContain("Enter the room");
    expect(goodbye).toMatch(/if \(still\) \{\s*closeTimer\.current = window\.setTimeout\(\(\) => !engaged\.current && end\(\), STILL_MS\)/);
    expect(goodbye).toContain("useState(still ? MESSAGE_LENGTH : 0)");
    expect(terminal).toContain("is-leaving-still");
    expect(css).toMatch(/\.term\.is-leaving-still > \.term-crt \{\s*visibility: visible;\s*animation: bye-fade-out 400ms/);
  });

  it("the inbox button opens a new tab and is never swallowed by tap-to-skip or a key", () => {
    expect(goodbye).toMatch(/className="bye-inbox"[\s\S]*?target="_blank"[\s\S]*?rel="noopener noreferrer"[\s\S]*?onPointerDown=\{keep\}/);
    expect(goodbye).toContain("event.stopPropagation()");
    expect(goodbye).toMatch(/\(event\.key === "Enter" \|\| event\.key === " "\) && target\?\.closest\?\.\("\.bye a, \.bye button"\)/);
    expect(goodbye).toContain("{inbox && (");
  });

  it("no CRT shutdown any more: letters go one by one from a copy React does not own", () => {
    expect(css).not.toMatch(/crt-off|crt-on|bye-static/);
    expect(goodbye).not.toMatch(/power-down|power-up|fillText|Glyph/);
    expect(goodbye).toContain("cloneNode(true)");
    expect(goodbye).toContain('"bye-gone"');
    expect(css).toMatch(/\.term\.is-leaving > \.term-crt,/);
    expect(css).toMatch(/\.bye-gone \{\s*visibility: hidden/);
    expect(goodbye).toContain('sound.play("tick")');
  });

  it("types the message on the empty screen with a caret, the buttons keeping their place", () => {
    expect(goodbye).toContain("typedLines(typed)");
    expect(goodbye).toContain("bye-caret");
    expect(css).toMatch(/\.bye-rest \{\s*visibility: hidden/);
    expect(css).toMatch(/\.bye-actions \{[^}]*visibility: hidden/);
  });
});

describe("arriving already subscribed", () => {
  const base = { seenIntro: false, signedUp: false, access: null as string | null };

  it("shows the signup screen only to a first-time visitor", () => {
    expect(skipsIntro(base)).toBe(false);
  });

  it("skips it for anyone who has seen it, subscribed here, or holds an access token", () => {
    expect(skipsIntro({ ...base, seenIntro: true })).toBe(true);
    expect(skipsIntro({ ...base, signedUp: true })).toBe(true);
    expect(skipsIntro({ ...base, access: "token" })).toBe(true);
  });

  it("starts in the room for them, and waits for a #rw= link before choosing for a first visit", () => {
    const game = src("./Game.tsx");
    expect(game).toMatch(/if \(skipsIntro\(current\) && !again\) \{[\s\S]*?setPhase\("room"\)/);
    expect(game).toMatch(/else void redeemed\.then\(\(\) => \(frame = requestAnimationFrame\(start\)\)\)/);
    expect(game).toContain('takeFragmentParam(window.location, window.history, "rw")');
  });
});
