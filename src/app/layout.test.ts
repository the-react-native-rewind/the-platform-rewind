import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const layout = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
const nextConfig = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
const posthogProvider = readFileSync(new URL("../components/PostHogProvider.tsx", import.meta.url), "utf8");
const analytics = readFileSync(new URL("../lib/analytics.ts", import.meta.url), "utf8");
const pixel = readFileSync(new URL("../components/RawlyticsScript.tsx", import.meta.url), "utf8");
const proxySrc = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");

const PIXEL_ORIGIN = "https://t.theplatformrewind.com";
const PIXEL_SRC = `${PIXEL_ORIGIN}/t.js`;

describe("Rawlytics pixel in the root layout", () => {
  it("preconnects and loads t.js as a parser-inserted async script in head", () => {
    const head = layout.slice(layout.indexOf("<head>"), layout.indexOf("</head>"));
    const body = layout.slice(layout.indexOf("<body"), layout.indexOf("</body>"));

    expect(head).toContain(`<link rel="preconnect" href="${PIXEL_ORIGIN}" />`);
    expect(head).toContain("<RawlyticsScript />");
    expect(pixel).toContain(`<script async src="${PIXEL_SRC}" />`);
    expect(pixel).not.toContain('"use client"');
    expect(pixel).not.toContain("Suspense");
    expect(head.indexOf(`rel="preconnect"`)).toBeLessThan(head.indexOf("<RawlyticsScript />"));
    expect(body).not.toContain(PIXEL_SRC);
    expect(layout).not.toContain("defer");
    expect(pixel).not.toContain("defer");
    expect(layout).not.toContain("next/script");
    expect(layout).toContain("document.currentScript");
  });

  it("keeps PostHogProvider wrapping page children", () => {
    expect(layout).toContain("<PostHogProvider>{children}</PostHogProvider>");
    expect(layout).toContain('from "@/components/PostHogProvider"');
  });
});

describe("Rawlytics pixel stays off unsubscribe", () => {
  it("proxy stamps the path on every page and layout gate reads it", () => {
    expect(proxySrc).toContain('headers.set(PATHNAME_HEADER, request.nextUrl.pathname)');
    expect(proxySrc).toContain('"/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"');
    expect(pixel).toContain("analyticsScriptAllowed(pathname)");
  });
});

describe("Rawlytics first-party ingest origin", () => {
  it("does not proxy /t.js or /t through Next.js rewrites", () => {
    expect(nextConfig).not.toMatch(/\brewrites\b/);
    expect(nextConfig).not.toContain("/t.js");
    expect(nextConfig).not.toMatch(/source:\s*["'`]\/t["'`]/);
    expect(nextConfig).toContain(`const rawlyticsHost = "${PIXEL_ORIGIN}"`);
  });
});

describe("PostHog during the Rawlytics parity audit", () => {
  it("still initializes PostHog from the existing provider and analytics helper", () => {
    expect(posthogProvider).toContain("initPostHog");
    expect(posthogProvider).toContain('from "@/lib/analytics"');
    expect(analytics).toContain('import posthog from "posthog-js"');
    expect(analytics).toContain("posthog.init");
    expect(analytics).toContain("posthog.capture");
  });
});
