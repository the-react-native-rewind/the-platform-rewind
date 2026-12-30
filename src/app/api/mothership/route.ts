import { streamText } from "ai";
import { isProductionDeploy } from "@/lib/deploy-env";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import {
  CHAT_BODY_BYTES,
  cleanHistory,
  createDailyCounter,
  DEFAULT_MODEL,
  gatewayConfigured,
  onCloudflare,
} from "@/lib/mothership/chat";
import { scriptedReply } from "@/lib/mothership/fallback";
import { SYSTEM_PROMPT } from "@/lib/mothership/lore";
import { plainTextFromModelSource } from "@/lib/mothership/stream";
import { getWorkersAiBinding, streamWorkersAi } from "@/lib/mothership/workers-ai";
import { checkAccess } from "@/lib/rewind/access";
import { clientKey, createRateLimiter, hitCloudflareRateLimit } from "@/lib/subscribe/rateLimit";

// Best effort, per instance: these slow one client down. The AI Gateway budget is the real cost cap.
const perIp = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 20, maxKeys: 5000 });
const perSession = createRateLimiter({ windowMs: 24 * 60 * 60 * 1000, max: 60, maxKeys: 5000 });
const modelCallsToday = createDailyCounter(Number(process.env.MOTHERSHIP_DAILY_MODEL_CAP) || 2000);

const encoder = new TextEncoder();

function textResponse(stream: ReadableStream<Uint8Array>, source: "model" | "script") {
  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-mothership": source },
  });
}

/** Types the scripted reply out in small pieces so it reads like the model's stream. */
function scripted(text: string): ReadableStream<Uint8Array> {
  const words = text.split(/(?<=\s)/);
  return new ReadableStream({
    async pull(controller) {
      const next = words.shift();
      if (next === undefined) {
        controller.close();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 28));
      controller.enqueue(encoder.encode(next));
    },
  });
}

function gatewayStream(messages: { role: "user" | "assistant"; content: string }[], signal: AbortSignal) {
  const result = streamText({
    model: process.env.AI_GATEWAY_MODEL?.trim() || DEFAULT_MODEL,
    instructions: SYSTEM_PROMPT,
    messages,
    maxOutputTokens: 180,
    temperature: 0.8,
    timeout: { totalMs: 15_000, firstChunkMs: 6_000 },
    abortSignal: signal,
    onError: ({ error }) => {
      console.error("[mothership] gateway error", error instanceof Error ? error.message : "unknown");
    },
  });
  return result.textStream;
}

async function modelTextStream(
  request: Request,
  messages: { role: "user" | "assistant"; content: string }[],
): Promise<AsyncIterable<string> | ReadableStream<Uint8Array> | null> {
  const workersAi = onCloudflare() ? await getWorkersAiBinding() : null;
  if (workersAi) {
    try {
      return await streamWorkersAi({
        ai: workersAi,
        messages,
        instructions: SYSTEM_PROMPT,
      });
    } catch (error) {
      console.error("[mothership] workers ai error", error instanceof Error ? error.message : "unknown");
    }
  }

  if (gatewayConfigured(request)) {
    return gatewayStream(messages, request.signal);
  }

  const fallbackAi = workersAi ?? (await getWorkersAiBinding());
  if (fallbackAi) {
    try {
      return await streamWorkersAi({
        ai: fallbackAi,
        messages,
        instructions: SYSTEM_PROMPT,
      });
    } catch (error) {
      console.error("[mothership] workers ai error", error instanceof Error ? error.message : "unknown");
    }
  }

  return null;
}

export async function POST(request: Request) {
  if (isCrossSite(request)) {
    return Response.json({ ok: false, error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  const ip = clientKey(request.headers);
  if (perIp.hit(ip) || (await hitCloudflareRateLimit("MOTHERSHIP_RATE_LIMIT", ip))) {
    return Response.json({ ok: false, error: "The line is busy. Wait a few minutes, Cadet." }, { status: 429 });
  }
  const raw = await readCappedBody(request, CHAT_BODY_BYTES);
  if (raw === "too-large") {
    return Response.json({ ok: false, error: "That transmission is too long." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "Send a JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ ok: false, error: "Send a JSON body." }, { status: 400 });
  }

  const messages = cleanHistory(body.messages);
  if (!messages) {
    return Response.json({ ok: false, error: "Send the conversation as messages." }, { status: 400 });
  }
  const last = messages[messages.length - 1]?.content ?? "";

  // No valid access token (a signup still waiting on its confirmation, a forged or unsigned token
  // in production): the scripted Mothership answers, and no model is called.
  const access = checkAccess(body.access);
  if (access.ok && perSession.hit(access.session)) {
    return Response.json({ ok: false, error: "The Mothership is resting. Come back tomorrow." }, { status: 429 });
  }

  const workersAiReady = onCloudflare() ? await workersAiAvailable() : false;
  const modelReady = workersAiReady || gatewayConfigured(request);
  const modelAllowed =
    access.ok &&
    modelReady &&
    (access.signed || !isProductionDeploy()) &&
    modelCallsToday.take();
  if (!modelAllowed) {
    return textResponse(scripted(scriptedReply(last)), "script");
  }

  const source = await modelTextStream(request, messages);
  if (!source) {
    return textResponse(scripted(scriptedReply(last)), "script");
  }

  const plain = await plainTextFromModelSource(source);
  const reader = plain.getReader();
  let first: Uint8Array | null = null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      first = value;
      break;
    }
  } catch {
    // Already logged by the provider helpers.
  }
  // Wait for the first chunk so an empty model stream is labelled script, not model.
  if (!first) {
    console.warn("[mothership] model stream yielded no text");
    await reader.cancel().catch(() => undefined);
    return textResponse(scripted(scriptedReply(last)), "script");
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(first);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value?.byteLength) continue;
          controller.enqueue(value);
        }
      } catch {
        // Already logged by the provider helpers.
      }
      controller.close();
    },
  });
  return textResponse(stream, "model");
}

async function workersAiAvailable(): Promise<boolean> {
  return (await getWorkersAiBinding()) !== null;
}
