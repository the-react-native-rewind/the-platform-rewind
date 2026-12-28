import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
const scene = readFileSync(new URL("./HallwayScene.tsx", import.meta.url), "utf8");
const game = readFileSync(new URL("../../game/Game.tsx", import.meta.url), "utf8");
const terminal = readFileSync(new URL("../../components/TerminalPage.tsx", import.meta.url), "utf8");
const home = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
const provider = readFileSync(new URL("../../components/PostHogProvider.tsx", import.meta.url), "utf8");

const DISCLOSURE =
  "We use Rawlytics, a first-party cookieless audience-measurement tool hosted on our Cloudflare account. It records page pathnames, referrer hostnames, country, device/browser/OS, and a daily anonymous hash. It does not use tracking cookies, does not store raw IP addresses, city, query strings, full referrer URLs, clicked text, link URLs, or raw error messages. Raw events are deleted after 30 days. Anonymous daily totals are deleted after 25 months. Data is used only to measure this site's audience and is not sold or combined with other sites. You can opt out at";

describe("Privacy Policy", () => {
  it("includes the Rawlytics AEPD disclosure and the full opt-out URL", () => {
    const normalized = page.replace(/\s+/g, " ").replace(/&apos;/g, "'");
    expect(normalized).toContain(DISCLOSURE);
    expect(page).toContain("https://t.theplatformrewind.com/optout");
    expect(page).toContain("href={RAWLYTICS_OPTOUT}");
    expect(page).toContain("Last updated: 28 December 2026");
    expect(page).toContain("PostHog");
  });

  it("uses a static dark hallway scene with no animation hooks", () => {
    expect(scene).toContain("privacy-scene");
    expect(scene).not.toMatch(/animation|requestAnimationFrame|setInterval/);
  });

  it("links to /privacy from the room, plain pages, and the noscript home", () => {
    expect(game).toContain('href="/privacy"');
    expect(terminal).toContain('href="/privacy"');
    expect(home).toContain('href="/privacy"');
  });

  it("records page views without the query string", () => {
    expect(provider).toContain('window.origin + pathname');
    expect(provider).not.toContain("`?${search}`");
    expect(provider).not.toContain('url += `?${search}`');
  });
});
