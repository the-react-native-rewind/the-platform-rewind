import { hasSignupAnalytics, readSignupAnalytics } from "@/lib/attribution";
import { normalizeEmail } from "@/lib/email";
import { clientKey, createRateLimiter, hitCloudflareRateLimit } from "@/lib/subscribe/rateLimit";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { getNewsletter, newsletters } from "@/lib/newsletters";
import { issueAccess } from "@/lib/rewind/access";
import { listNames, parseNewsletterSelection, subscribeToSelected } from "@/lib/subscribe/subscribe";

// In-memory 8 / 10 minutes per isolate. On Cloudflare, SUBSCRIBE_RATE_LIMIT also applies.
const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8, maxKeys: 5000 });

export async function POST(request: Request) {
  if (isCrossSite(request)) {
    return Response.json({ ok: false, error: "Cross-site requests are not allowed." }, { status: 403 });
  }

  const ip = clientKey(request.headers);
  if (limiter.hit(ip) || (await hitCloudflareRateLimit("SUBSCRIBE_RATE_LIMIT", ip))) {
    return Response.json({ ok: false, error: "Slow down a moment and try again." }, { status: 429 });
  }

  const raw = await readCappedBody(request);
  if (raw === "too-large") {
    return Response.json({ ok: false, error: "That request is too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ ok: false, error: "Send a JSON body." }, { status: 400 });
  }

  if (!payload || typeof payload !== "object") {
    return Response.json({ ok: false, error: "Send a JSON body." }, { status: 400 });
  }

  const body = payload as Record<string, unknown>;
  const honeypot = typeof body.hp_field === "string" ? body.hp_field.trim() : "";
  if (honeypot) {
    console.info("[platform-rewind] honeypot rejected a signup");
    const selected = parseNewsletterSelection(body.newsletters);
    const names =
      "ids" in selected
        ? selected.ids.map((id) => getNewsletter(id).name)
        : newsletters.map((newsletter) => newsletter.name);
    return Response.json({
      ok: true,
      partial: false,
      mode: "live",
      preview: false,
      lines: ["Almost in.", `Check your inbox and confirm ${listNames(names)}.`],
      results: [],
      access: null,
      pending: true,
    });
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return Response.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  }

  const selected = parseNewsletterSelection(body.newsletters);
  if ("error" in selected) {
    return Response.json({ ok: false, error: selected.error }, { status: 400 });
  }

  const analytics = readSignupAnalytics(body);
  const outcome = await subscribeToSelected(email, selected.ids, hasSignupAnalytics(analytics) ? analytics : undefined);
  if (!outcome.body.ok) {
    return Response.json(outcome.body, { status: outcome.status });
  }
  // An access token only for a signup that needs no confirmation (a preview, or a list that adds
  // people directly). A pending signup, including a cooldown repeat, gets no token and no session:
  // the token is minted when the confirmation link is used (/api/confirm), and until then the
  // Mothership answers from its script.
  const succeeded = outcome.body.results.filter((result) => result.ok);
  const pending = succeeded.length === 0 || succeeded.some((result) => result.needsConfirmation);
  const access = pending ? null : issueAccess("site", succeeded.map((result) => result.id));
  return Response.json({ ...outcome.body, access, pending }, { status: outcome.status });
}
