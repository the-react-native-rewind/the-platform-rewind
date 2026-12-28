/**
 * Strip identifiers that must never reach Rawlytics: emails, names, phones,
 * free-text answers, and raw tokens. Query strings and hashes are cut from
 * URL-like values so unsubscribe and confirm links cannot leak an address.
 */

const EMAIL_LIKE = /@|%40/i;
const PHONE_LIKE = /^\+?[\d\s().-]{7,20}$/;

const BLOCKED_KEYS = new Set([
  "email",
  "e",
  "name",
  "firstName",
  "first_name",
  "phone",
  "token",
  "t",
  "access",
  "comment",
  "note",
  "wantsNote",
  "bottleneckNote",
  "q1Other",
  "workingOn",
  "feedbackToken",
]);

function stripQueryAndHash(value: string): string {
  const query = value.indexOf("?");
  const hash = value.indexOf("#");
  let end = value.length;
  if (query >= 0) end = Math.min(end, query);
  if (hash >= 0) end = Math.min(end, hash);
  return value.slice(0, end);
}

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || value.startsWith("/");
}

function looksLikePhone(value: string): boolean {
  if (!PHONE_LIKE.test(value.trim())) return false;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

/** Return a cleaned copy of event properties. Blocked keys and values are omitted. */
export function sanitizeRawlyticsProps(properties?: Record<string, unknown>): Record<string, unknown> {
  if (!properties) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (key === "event" || BLOCKED_KEYS.has(key)) continue;
    if (typeof value === "string") {
      const stripped = looksLikeUrl(value) || /[?#]/.test(value) ? stripQueryAndHash(value) : value;
      if (!stripped || EMAIL_LIKE.test(stripped) || looksLikePhone(stripped)) continue;
      cleaned[key] = stripped;
      continue;
    }
    cleaned[key] = value;
  }
  return cleaned;
}
