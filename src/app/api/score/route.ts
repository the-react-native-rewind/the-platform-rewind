import { clientKey, createRateLimiter } from "@/lib/subscribe/rateLimit";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { emailScoreAlert } from "@/lib/score/alert";
import { redactEmail } from "@/lib/email";
import { saveScoreLead } from "@/lib/score/notion";
import { buildScoreResult } from "@/lib/score/result";
import { parseScoreSubmission } from "@/lib/score/validate";

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8, maxKeys: 5000 });

export async function POST(request: Request) {
  if (isCrossSite(request)) {
    return Response.json({ ok: false, error: "Cross-site requests are not allowed." }, { status: 403 });
  }

  if (limiter.hit(clientKey(request.headers))) {
    return Response.json({ ok: false, error: "Slow down a moment and try again." }, { status: 429 });
  }

  const raw = await readCappedBody(request, 8_192);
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
    return Response.json({
      ok: true,
      result: buildScoreResult({
        q1: "other",
        q1Other: "",
        q2: 2,
        q3: 2,
        q4: 2,
        q5: "booking",
        q6: 2,
        turnover: "under-50k",
      }),
    });
  }

  const parsed = parseScoreSubmission(body);
  if (typeof parsed === "string") {
    return Response.json({ ok: false, error: parsed }, { status: 400 });
  }

  const result = buildScoreResult(parsed.answers);
  const notion = await saveScoreLead(parsed, result);
  if (notion !== "saved") {
    console.error(`[platform-rewind] score lead NOT saved for ${redactEmail(parsed.email)} notion ${notion}`);
    let alert: string;
    try {
      alert = await emailScoreAlert(parsed, result, notion);
    } catch {
      alert = "failed";
    }
    if (alert !== "sent") {
      console.error(`[platform-rewind] score lead fallback alert ${alert} for ${redactEmail(parsed.email)}`);
    }
  }

  return Response.json({
    ok: true,
    result,
    saved: notion === "saved",
  });
}
