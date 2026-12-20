import { parseGroupApplication } from "@/lib/group/apply";
import { emailGroupSignup } from "@/lib/group/notify";
import { redactEmail } from "@/lib/email";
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

  // No disk writes: the Vercel bundle is read-only (EROFS). The email is the record.
  const mailed = await emailGroupSignup(parsed);
  console.info(`[platform-rewind] group form for ${redactEmail(parsed.email)} mail ${mailed}`);
  if (mailed === "skipped") {
    console.error("[platform-rewind] group form email not configured (RESEND_API_KEY / CONFIRM_FROM)");
    return Response.json({ ok: false, error: "Applications are temporarily unavailable. Please try again later." }, { status: 503 });
  }
  if (mailed !== "sent") {
    return Response.json({ ok: false, error: "We couldn't send your application. Please try again." }, { status: 502 });
  }
  return Response.json({ ok: true, email: parsed.email });
}
