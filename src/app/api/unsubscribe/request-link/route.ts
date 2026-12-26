import { normalizeEmail, redactEmail } from "@/lib/email";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";
import { siteUrl } from "@/lib/subscribe/site";
import { NEWSLETTER_LABEL, parseUnsubscribeNewsletter } from "@/lib/subscribe/unsubscribe";
import { resendContactExists, sendUnsubscribeLinkEmail } from "@/lib/subscribe/unsubscribe-resend";
import { signUnsubscribeLinkToken, unsubscribeSecret } from "@/lib/subscribe/unsubscribe-token";

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 4, maxKeys: 5000 });
const emailCooldown = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 1, maxKeys: 5000 });

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

const SENT = {
  ok: true,
  message: "If that address is on a Rewind list, we just sent an unsubscribe link. Check your inbox.",
};

/**
 * Anyone can ask for a link, but only the inbox owner can use it. The response
 * never says whether the address is subscribed.
 */
export async function POST(request: Request) {
  if (isCrossSite(request)) return json({ ok: false, error: "Cross-site requests are not allowed." }, 403);
  if (limiter.hit(clientKey(request.headers))) {
    return json({ ok: false, error: "Slow down a moment and try again." }, 429);
  }

  const raw = await readCappedBody(request);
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

  if (emailCooldown.hit(email)) return json(SENT);

  const secret = unsubscribeSecret();
  if (!secret) return json({ ok: false, error: "Unsubscribe is not configured." }, 503);

  // Only email existing contacts, so this form cannot be used to spam strangers.
  // Same response either way, so it never reveals who is on the list.
  const contact = await resendContactExists(email);
  if (contact === "no") {
    console.info(`[platform-rewind] unsubscribe link skipped for ${redactEmail(email)} (not a contact)`);
    return json(SENT);
  }
  if (contact === "error") {
    console.error(`[platform-rewind] unsubscribe contact lookup failed for ${redactEmail(email)}`);
    return json(SENT);
  }

  const token = signUnsubscribeLinkToken(secret, email, newsletter);
  const link = `${siteUrl()}/unsubscribe?n=${encodeURIComponent(newsletter)}&e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}&s=website`;

  const sent = await sendUnsubscribeLinkEmail({
    email,
    newsletterName: NEWSLETTER_LABEL[newsletter],
    link,
  });
  if (!sent.configured) return json({ ok: false, error: "Unsubscribe is not configured." }, 503);
  if (!sent.ok) {
    console.error(`[platform-rewind] unsubscribe link email failed for ${redactEmail(email)}`);
    return json({ ok: false, error: "We could not send that email just now. Try again in a few minutes." }, 502);
  }

  console.info(`[platform-rewind] unsubscribe link sent for ${redactEmail(email)} (${newsletter})`);
  return json(SENT);
}
