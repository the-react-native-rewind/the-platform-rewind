#!/usr/bin/env node
/**
 * Crawl GET routes on a deployed or local site and optionally compare with a live origin.
 *
 * Usage: node scripts/cf-crawl.mjs <baseUrl> [compareUrl]
 *
 * Never requests confirm, unsubscribe, webhook, or send endpoints.
 */

const SKIP_PATH = [
  /^\/api\/confirm(?:\/|$|\?)/i,
  /^\/api\/unsubscribe(?:\/|$|\?)/i,
  /^\/api\/subscribe(?:\/|$|\?)/i,
  /^\/api\/score(?:\/|$|\?)/i,
  /^\/api\/group(?:\/|$|\?)/i,
  /^\/api\/mothership(?:\/|$|\?)/i,
  /^\/api\/access(?:\/|$|\?)/i,
  /webhook/i,
  /\/send(?:\/|$|\?)/i,
];

const SEED_PATHS = [
  "/",
  "/score",
  "/join",
  "/privacy",
  "/unsubscribe",
  "/confirmed/ok",
  "/confirmed/pending",
  "/confirmed/expired",
  "/confirmed/invalid",
  "/confirmed/error",
  "/api/readers",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico",
  "/icon.svg",
  "/opengraph-image",
];

const ASSET_EXT = /\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|mp4|webm|json|txt|xml)$/i;

function usage() {
  console.error("Usage: node scripts/cf-crawl.mjs <baseUrl> [compareUrl]");
  process.exit(2);
}

function normalizeBase(value) {
  const url = new URL(value);
  url.hash = "";
  url.search = "";
  if (url.pathname !== "/" && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url;
}

function shouldSkip(pathname) {
  return SKIP_PATH.some((pattern) => pattern.test(pathname));
}

function sameOrigin(base, href) {
  try {
    const url = new URL(href, base);
    return url.origin === base.origin ? url : null;
  } catch {
    return null;
  }
}

function extractLinks(base, html) {
  const found = new Set();
  const patterns = [
    /\b(?:href|src)=["']([^"']+)["']/gi,
    /\bsrcset=["']([^"']+)["']/gi,
    /url\((['"]?)([^"')]+)\1\)/gi,
  ];
  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const raw = match[2] ?? match[1];
      if (!raw) continue;
      for (const piece of raw.split(",")) {
        const candidate = piece
          .trim()
          .split(/\s+/)[0]
          ?.replaceAll("&amp;", "&")
          .replaceAll("&quot;", '"');
        if (!candidate || candidate.startsWith("data:") || candidate.startsWith("mailto:")) continue;
        const url = sameOrigin(base, candidate);
        if (!url) continue;
        if (shouldSkip(url.pathname)) continue;
        found.add(url.pathname + url.search);
      }
    }
  }
  return found;
}

async function fetchOnce(url) {
  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: { "user-agent": "platform-rewind-cf-crawl/1.0" },
  });
  const location = response.headers.get("location");
  return { response, location };
}

async function crawl(base) {
  const queue = [...SEED_PATHS];
  const seen = new Set();
  const results = [];

  while (queue.length > 0) {
    const path = queue.shift();
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const pathname = path.split("?")[0] ?? path;
    if (shouldSkip(pathname)) continue;

    const url = new URL(path, base);
    let status = 0;
    let location = null;
    let contentType = "";
    let robots = "";
    let body = "";
    try {
      const fetched = await fetchOnce(url);
      status = fetched.response.status;
      location = fetched.location;
      contentType = fetched.response.headers.get("content-type") ?? "";
      robots = fetched.response.headers.get("x-robots-tag") ?? "";
      if (status >= 200 && status < 400 && /text\/html|javascript|css|json|xml|svg/i.test(contentType)) {
        body = await fetched.response.text();
      } else {
        await fetched.response.arrayBuffer().catch(() => undefined);
      }
    } catch (error) {
      results.push({
        path,
        status: 0,
        location: null,
        robots: "",
        error: error instanceof Error ? error.message : "fetch failed",
      });
      continue;
    }

    results.push({ path, status, location, robots, contentType });

    if (location) {
      const next = sameOrigin(base, location);
      if (next && !shouldSkip(next.pathname)) queue.push(next.pathname + next.search);
    }

    if (body && /text\/html/i.test(contentType)) {
      for (const link of extractLinks(base, body)) {
        if (!seen.has(link)) queue.push(link);
      }
    }

    if (ASSET_EXT.test(pathname) || pathname.startsWith("/_next/")) {
      continue;
    }
  }

  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

function workersDevRobotsOk(base, row, other) {
  if (row.path !== "/robots.txt") return false;
  if (!base.hostname.endsWith(".workers.dev")) return false;
  return (row.status === 200 || row.status === 404) && (other.status === 200 || other.status === 404);
}

function compare(local, live, base) {
  const liveByPath = new Map(live.map((row) => [row.path, row]));
  const failures = [];
  for (const row of local) {
    const other = liveByPath.get(row.path);
    if (!other) continue;
    if (workersDevRobotsOk(base, row, other)) continue;
    const localTarget = row.location ? new URL(row.location, "https://example.invalid").pathname : "";
    const liveTarget = other.location ? new URL(other.location, "https://example.invalid").pathname : "";
    if (row.status !== other.status || localTarget !== liveTarget) {
      failures.push({
        path: row.path,
        local: { status: row.status, location: row.location },
        live: { status: other.status, location: other.location },
      });
    }
  }
  return failures;
}

const baseArg = process.argv[2];
const compareArg = process.argv[3];
if (!baseArg) usage();

const base = normalizeBase(baseArg);
const local = await crawl(base);
const failures = [];
for (const row of local) {
  if (row.status === 0) failures.push({ path: row.path, error: row.error });
}

let compared = [];
if (compareArg) {
  compared = compare(local, await crawl(normalizeBase(compareArg)), base);
}

const summary = {
  base: base.origin,
  crawled: local.length,
  failures: failures.length + compared.length,
  results: local,
  compareFailures: compared,
};

console.log(JSON.stringify(summary, null, 2));
if (summary.failures > 0) process.exit(1);
