import type { ChatMessage } from "@/lib/mothership/chat";
import { workersAiTextStream } from "@/lib/mothership/stream";

/**
 * Stronger current Workers AI instruct model. No extra account or API key
 * beyond the Worker binding. Override with WORKERS_AI_MODEL.
 */
export const DEFAULT_WORKERS_AI_MODEL = "@cf/google/gemma-4-26b-a4b-it";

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

export { workersAiTextStream };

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
