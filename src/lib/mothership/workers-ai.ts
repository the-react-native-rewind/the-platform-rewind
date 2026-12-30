import type { ChatMessage } from "@/lib/mothership/chat";

/** Fast instruct model on Workers AI. No extra account or API key beyond the Worker binding. */
export const DEFAULT_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export type WorkersAiBinding = {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
};

export async function getWorkersAiBinding(): Promise<WorkersAiBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const ai = (env as { AI?: WorkersAiBinding }).AI;
    return ai && typeof ai.run === "function" ? ai : null;
  } catch {
    return null;
  }
}

export async function workersAiConfigured(): Promise<boolean> {
  return (await getWorkersAiBinding()) !== null;
}

function textFromSsePayload(payload: string): string {
  if (!payload || payload === "[DONE]") return "";
  try {
    const parsed: unknown = JSON.parse(payload);
    if (!parsed || typeof parsed !== "object") return "";
    const record = parsed as Record<string, unknown>;
    if (typeof record.response === "string") return record.response;
    const choices = record.choices;
    if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
      const delta = (choices[0] as { delta?: { content?: unknown } }).delta;
      if (typeof delta?.content === "string") return delta.content;
    }
  } catch {
    return "";
  }
  return "";
}

/** Turns a Workers AI SSE byte stream into plain text chunks. */
export function workersAiTextStream(source: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = source.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const text = textFromSsePayload(trimmed.slice(5).trim());
            if (text) controller.enqueue(encoder.encode(text));
          }
        }
        const tail = buffer.trim();
        if (tail.startsWith("data:")) {
          const text = textFromSsePayload(tail.slice(5).trim());
          if (text) controller.enqueue(encoder.encode(text));
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}

export async function streamWorkersAi(options: {
  ai: WorkersAiBinding;
  messages: ChatMessage[];
  instructions: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<ReadableStream<Uint8Array>> {
  const model = options.model?.trim() || process.env.WORKERS_AI_MODEL?.trim() || DEFAULT_WORKERS_AI_MODEL;
  const result = await options.ai.run(model, {
    messages: [{ role: "system", content: options.instructions }, ...options.messages],
    stream: true,
    max_tokens: options.maxTokens ?? 180,
    temperature: options.temperature ?? 0.8,
  });

  if (result instanceof ReadableStream) {
    return workersAiTextStream(result);
  }

  if (result && typeof result === "object" && "response" in result && typeof (result as { response: unknown }).response === "string") {
    const text = (result as { response: string }).response;
    return new ReadableStream({
      start(controller) {
        if (text) controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
  }

  throw new Error("Workers AI returned an unexpected response.");
}
