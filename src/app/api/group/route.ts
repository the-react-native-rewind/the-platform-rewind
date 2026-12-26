import { parseGroupApplication } from "@/lib/group/apply";
import { saveWhatsAppApplication } from "@/lib/group/notion";
import { redactEmail } from "@/lib/email";
import { fallbackDistinctId } from "@/lib/newsletter-confirmed";
import { sendRawlyticsWebhook } from "@/lib/rawlytics-server";
import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";
import { isCrossSite, readCappedBody } from "@/lib/http/request";

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8, maxKeys: 5000 });

export async function POST(request: Request) {
  if (isCrossSite(request)) {
    return Response.json({ ok: false, error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  if (limiter.hit(clientKey(request.headers))) {
    return Response.json({ ok: false, error: "Slow down a moment and try again." }, { status: 429 });
  }

  const raw = await readCappedBody(request, 12_000);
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
  if (typeof body.hp_field === "string" && body.hp_field.trim()) {
    return Response.json({ ok: true });
  }

  const parsed = parseGroupApplication(body);
  if (typeof parsed === "string") {
    return Response.json({ ok: false, error: parsed }, { status: 400 });
  }

  const notion = await saveWhatsAppApplication(parsed);
  if (notion !== "saved") {
    console.error(`[platform-rewind] group form NOT saved for ${redactEmail(parsed.email)} notion ${notion}`);
  } else {
    console.info(`[platform-rewind] group form saved for ${redactEmail(parsed.email)} notion ${notion}`);
  }
  if (notion === "skipped") {
    return Response.json({ ok: false, error: "Applications are paused, try again later." }, { status: 503 });
  }
  if (notion === "failed") {
    return Response.json({ ok: false, error: "Could not save your application, please try again." }, { status: 502 });
  }
  // /join posts here. Record join_completed only after the application is saved.
  // Rawlytics records this event from the webhook; the browser pixel skips it.
  try {
    const visitor_id = fallbackDistinctId(parsed.email);
    await sendRawlyticsWebhook({
      event: "join_completed",
      path: "/join",
      visitor_id,
      // Same applicant always hashes to the same id, so a retried webhook is one completion.
      dedupe_key: `join_completed:${visitor_id}`,
    });
  } catch {
    // A webhook failure must not change the join response.
  }
  return Response.json({ ok: true, email: parsed.email });
}
