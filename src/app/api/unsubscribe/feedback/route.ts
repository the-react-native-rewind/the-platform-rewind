import { createHash } from "node:crypto";
import { normalizeEmail, redactEmail } from "@/lib/email";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { fallbackDistinctId } from "@/lib/newsletter-confirmed";
import { sendRawlyticsWebhook } from "@/lib/rawlytics-server";
import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";
import {
  isUnsubscribeReason,
  parseUnsubscribeNewsletter,
  parseUnsubscribeSource,
} from "@/lib/subscribe/unsubscribe";
import { saveUnsubscribeFeedback } from "@/lib/subscribe/unsubscribe-notion";
import { UNSUBSCRIBE_FEEDBACK_TTL_MS, unsubscribeSecret, verifyFeedbackToken } from "@/lib/subscribe/unsubscribe-token";

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8, maxKeys: 5000 });
const COMMENT_MAX = 2000;
const USED_MAX = 5000;
/** Digests of feedback tokens already used on this instance, with their expiry. */
const usedFeedbackTokens = new Map<string, number>();

/** True the first time a token is seen; false for a replay. */
function claimFeedbackToken(token: string, now = Date.now()): boolean {
  for (const [digest, expires] of usedFeedbackTokens) {
    if (expires <= now) usedFeedbackTokens.delete(digest);
  }
  const digest = createHash("sha256").update(token).digest("hex");
  if (usedFeedbackTokens.has(digest)) return false;
  if (usedFeedbackTokens.size >= USED_MAX) {
    const oldest = usedFeedbackTokens.keys().next().value;
    if (oldest) usedFeedbackTokens.delete(oldest);
  }
  usedFeedbackTokens.set(digest, now + UNSUBSCRIBE_FEEDBACK_TTL_MS);
  return true;
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  if (isCrossSite(request)) return json({ ok: false, error: "Cross-site requests are not allowed." }, 403);
  if (limiter.hit(clientKey(request.headers))) {
    return json({ ok: false, error: "Slow down a moment and try again." }, 429);
  }

  const raw = await readCappedBody(request, 4096);
  if (raw === "too-large") return json({ ok: false, error: "That request is too large." }, 413);

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "Send a JSON body." }, 400);
  }
  if (!payload || typeof payload !== "object") return json({ ok: false, error: "Send a JSON body." }, 400);

  const body = payload as Record<string, unknown>;
  const email = normalizeEmail(body.email);
  if (!email) return json({ ok: false, error: "Enter a valid email address." }, 400);

  const newsletter = parseUnsubscribeNewsletter(body.newsletter);
  const source = parseUnsubscribeSource(body.source);
  const reason = body.reason;
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, COMMENT_MAX) : "";
  const feedbackToken = typeof body.feedbackToken === "string" ? body.feedbackToken.trim() : "";

  if (!isUnsubscribeReason(reason)) {
    return json({ ok: false, error: "Pick a reason, or skip this question." }, 400);
  }
  if (!feedbackToken) return json({ ok: false, error: "This feedback form has expired." }, 400);

  const secret = unsubscribeSecret();
  if (!secret) return json({ ok: false, error: "Unsubscribe is not configured." }, 503);

  const checked = verifyFeedbackToken(secret, feedbackToken, email, newsletter);
  if (!checked.ok) {
    return json({ ok: false, error: "This feedback form has expired." }, 400);
  }
  if (!claimFeedbackToken(feedbackToken)) {
    return json({ ok: false, error: "This feedback was already sent." }, 409);
  }

  const notion = await saveUnsubscribeFeedback({
    email,
    newsletter,
    source,
    reason,
    comment,
  });
  console.info(`[platform-rewind] unsubscribe feedback for ${redactEmail(email)} notion ${notion}`);

  try {
    await sendRawlyticsWebhook({
      event: "unsubscribe_feedback",
      path: "/unsubscribe",
      visitor_id: fallbackDistinctId(email),
      reason,
      newsletter,
      source,
    });
  } catch {
    // A webhook failure must not change the feedback response.
  }

  return json({ ok: true });
}
