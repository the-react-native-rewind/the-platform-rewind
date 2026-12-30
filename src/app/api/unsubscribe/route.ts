import { normalizeEmail, redactEmail } from "@/lib/email";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";
import { verifyUnsubscribeTokenWithLegacy } from "@/lib/subscribe/legacy-unsubscribe";
import { parseUnsubscribeNewsletter, parseUnsubscribeSource } from "@/lib/subscribe/unsubscribe";
import { unsubscribeResendContact } from "@/lib/subscribe/unsubscribe-resend";
import { signFeedbackToken, unsubscribeSecret } from "@/lib/subscribe/unsubscribe-token";

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8, maxKeys: 5000 });

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

/** Loading /unsubscribe never unsubscribes. The Confirm button POSTs here. */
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
  const source = parseUnsubscribeSource(body.source);
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const unsubscribeAll = body.unsubscribeAll === true;
  if (!token) return json({ ok: false, error: "This unsubscribe link is missing its code." }, 400);

  const secret = unsubscribeSecret();
  if (!secret) return json({ ok: false, error: "Unsubscribe is not configured." }, 503);

  const checked = await verifyUnsubscribeTokenWithLegacy({
    secret,
    token,
    email,
    newsletter,
    clientKey: clientKey(request.headers),
  });
  if (!checked.ok) {
    return json(
      {
        ok: false,
        error:
          checked.reason === "expired"
            ? "That unsubscribe link has expired. Request a new one."
            : "That unsubscribe link is not valid. Request a new one.",
        reason: checked.reason,
      },
      400,
    );
  }

  const outcome = await unsubscribeResendContact(email, newsletter, unsubscribeAll);
  if (!outcome.configured) {
    return json({ ok: false, error: "Unsubscribe is not configured." }, 503);
  }
  if (!outcome.ok) {
    console.error(`[platform-rewind] unsubscribe failed for ${redactEmail(email)} (${newsletter})`);
    return json({ ok: false, error: "We could not unsubscribe you just now. Try again in a few minutes." }, 502);
  }

  const resultNewsletter = unsubscribeAll ? "all" : newsletter;
  console.info(
    `[platform-rewind] unsubscribed ${redactEmail(email)} from ${resultNewsletter} (${source})${
      outcome.alreadyUnsubscribed ? " already" : ""
    }`,
  );

  return json({
    ok: true,
    alreadyUnsubscribed: outcome.alreadyUnsubscribed,
    newsletter: resultNewsletter,
    feedbackToken: signFeedbackToken(secret, email, resultNewsletter),
  });
}
