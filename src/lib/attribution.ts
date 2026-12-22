/**
 * First-touch attribution for the subscribe funnel.
 *
 * The landing query is stored once, in sessionStorage and localStorage, and then
 * forwarded with the signup so /api/confirm can put it on newsletter_confirmed.
 * Later campaigns do not overwrite it. The email address is never stored here.
 */

export type Attribution = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  ref_host?: string;
  landing_path?: string;
  first_seen_at?: string;
};

/** What /api/subscribe accepts and the confirmation token carries. */
export type SignupAnalytics = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  ref_host?: string;
  landing_path?: string;
  signup_location?: string;
  distinct_id?: string;
  issue?: number;
};

const STORAGE_KEY = "prw_attr";
const MAX_LEN = 100;
const OWN_HOSTS = ["theplatformrewind.com", "platformrewind.com", "localhost", "127.0.0.1"];

const ATTR_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "ref_host",
  "landing_path",
  "first_seen_at",
] as const;

/** Fields the signup request and the confirmation token are allowed to carry. */
export const FORWARDED_ATTRIBUTION = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "ref_host",
  "landing_path",
] as const;

const LOWERCASE_KEYS = new Set<keyof Attribution>([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "ref_host",
]);

export const SIGNUP_LOCATIONS = [
  "quick",
  "terminal",
  "cabinet",
  "hud",
  "nav",
  "hero",
  "inline",
  "footer",
  "subscribe_page",
  "popup",
  "leadmagnet",
] as const;

export type SignupLocation = (typeof SIGNUP_LOCATIONS)[number];

function cleanToken(value: unknown, lower: boolean, max = MAX_LEN): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, max);
  if (!trimmed || /[\u0000-\u001f\u007f@]/.test(trimmed)) return undefined;
  return lower ? trimmed.toLowerCase() : trimmed;
}

function cleanPath(value: unknown): string | undefined {
  const trimmed = cleanToken(value, false);
  if (!trimmed || !trimmed.startsWith("/") || /[?#\s]/.test(trimmed)) return undefined;
  return trimmed;
}

function parseStored(raw: string): Attribution | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const attribution = sanitizeAttribution(parsed);
    return Object.keys(attribution).length ? attribution : null;
  } catch {
    return null;
  }
}

function safeStorage(kind: "sessionStorage" | "localStorage"): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window[kind];
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  for (const kind of ["sessionStorage", "localStorage"] as const) {
    try {
      const raw = safeStorage(kind)?.getItem(STORAGE_KEY);
      if (raw && parseStored(raw)) return raw;
    } catch {
      /* a blocked store is not attribution */
    }
  }
  return null;
}

function writeRaw(raw: string) {
  for (const kind of ["sessionStorage", "localStorage"] as const) {
    try {
      safeStorage(kind)?.setItem(STORAGE_KEY, raw);
    } catch {
      /* private mode can reject both stores; the request still proceeds */
    }
  }
}

function bareHost(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^www\./, "");
}

function isOwnHost(hostname: string): boolean {
  const host = bareHost(hostname);
  if (!host) return true;
  if (OWN_HOSTS.some((own) => host === own || host.endsWith(`.${own}`))) return true;
  try {
    const current = bareHost(window.location.hostname);
    if (current && host === current) return true;
  } catch {
    /* location can be missing in a non-browser test */
  }
  return false;
}

/** Record the landing URL once. A later visit in this browser does not replace it. */
export function captureFirstTouch() {
  if (typeof window === "undefined") return;
  if (readRaw()) return;

  let url: URL;
  try {
    url = new URL(window.location.href);
  } catch {
    return;
  }

  let ref_host: string | undefined;
  try {
    const referrer = typeof document !== "undefined" ? document.referrer : "";
    const host = referrer ? bareHost(new URL(referrer).hostname) : "";
    if (host && !isOwnHost(host)) ref_host = host.slice(0, MAX_LEN);
  } catch {
    /* a malformed referrer is not attribution */
  }

  const attribution: Attribution = {
    utm_source: cleanToken(url.searchParams.get("utm_source"), true),
    utm_medium: cleanToken(url.searchParams.get("utm_medium"), true),
    utm_campaign: cleanToken(url.searchParams.get("utm_campaign"), true),
    utm_content: cleanToken(url.searchParams.get("utm_content"), true),
    ref_host,
    landing_path: cleanPath(url.pathname),
    first_seen_at: new Date().toISOString(),
  };
  const stored = sanitizeAttribution(attribution);
  if (!Object.keys(stored).length) return;
  writeRaw(JSON.stringify(stored));
}

export function getAttribution(): Attribution | null {
  const raw = readRaw();
  return raw ? parseStored(raw) : null;
}

export function sanitizeAttribution(input: unknown): Attribution {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const record = input as Record<string, unknown>;
  const attribution: Attribution = {};
  for (const key of ATTR_KEYS) {
    if (key === "landing_path") {
      const path = cleanPath(record[key]);
      if (path) attribution.landing_path = path;
      continue;
    }
    if (key === "first_seen_at") {
      const seen = cleanToken(record[key], false, 40);
      if (seen && /^\d{4}-\d{2}-\d{2}T/.test(seen)) attribution.first_seen_at = seen;
      continue;
    }
    const value = cleanToken(record[key], LOWERCASE_KEYS.has(key));
    if (value) attribution[key] = value;
  }
  return attribution;
}

export function attributionFields(attribution: Attribution | null): Partial<Record<(typeof FORWARDED_ATTRIBUTION)[number], string>> {
  const fields: Partial<Record<(typeof FORWARDED_ATTRIBUTION)[number], string>> = {};
  if (!attribution) return fields;
  for (const key of FORWARDED_ATTRIBUTION) {
    const value = attribution[key];
    if (value) fields[key] = value;
  }
  return fields;
}

export function sanitizeSignupLocation(value: unknown): SignupLocation | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toLowerCase();
  return SIGNUP_LOCATIONS.find((location) => location === cleaned) ?? null;
}

export function sanitizeDistinctId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > 200 || !/^[\w$.:-]+$/.test(cleaned)) return null;
  return cleaned;
}

export function sanitizeIssue(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1_000_000) return value;
  if (typeof value === "string" && /^\d{1,6}$/.test(value.trim())) return Number(value.trim());
  return null;
}

export function readSignupAnalytics(input: unknown): SignupAnalytics {
  const attribution = sanitizeAttribution(input);
  const record = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const analytics: SignupAnalytics = {};
  for (const key of FORWARDED_ATTRIBUTION) {
    const value = attribution[key];
    if (value) analytics[key] = value;
  }
  const location = sanitizeSignupLocation(record.signup_location);
  if (location) analytics.signup_location = location;
  const distinctId = sanitizeDistinctId(record.distinct_id);
  if (distinctId) analytics.distinct_id = distinctId;
  const issue = sanitizeIssue(record.issue);
  if (issue !== null) analytics.issue = issue;
  return analytics;
}

export function hasSignupAnalytics(analytics: SignupAnalytics | null | undefined): analytics is SignupAnalytics {
  return Boolean(analytics && Object.keys(analytics).length > 0);
}
