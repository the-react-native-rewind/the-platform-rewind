import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

function posthogCspHosts(): string {
  const hosts = ["https://*.posthog.com"];
  const customHost = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (!customHost) return hosts.join(" ");
  try {
    const origin = new URL(customHost).origin;
    if (!origin.endsWith(".posthog.com") && origin !== "https://posthog.com") {
      hosts.push(origin);
    }
  } catch {
    // Ignore a malformed host; the default PostHog wildcard still applies.
  }
  return hosts.join(" ");
}

const posthogHosts = posthogCspHosts();
const rawlyticsHost = "https://t.theplatformrewind.com";

/**
 * Content Security Policy. Next.js inlines small bootstrap scripts, and a per-request nonce
 * would make every page dynamic, so script-src keeps 'unsafe-inline'. Everything else is
 * pinned to what the game uses: its own scripts, fonts and API routes, and the tape deck's
 * youtube-nocookie.com player frames (a plain embed, so no YouTube script runs on this origin),
 * YouTube thumbnails from i.ytimg.com for the corkboard's latest tape, PostHog for
 * product analytics on /score and /join, and Rawlytics first-party analytics.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${posthogHosts} ${rawlyticsHost}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "media-src 'self'",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""} ${posthogHosts} ${rawlyticsHost}`,
  "worker-src 'self' blob: data:",
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // `next dev` blocks dev assets from 127.0.0.1 unless this host is listed.
  allowedDevOrigins: ["127.0.0.1"],
  outputFileTracingIncludes: {
    "/blog": ["./content/blog/**/*"],
    "/blog/[slug]": ["./content/blog/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
