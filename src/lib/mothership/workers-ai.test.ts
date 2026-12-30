import { describe, expect, it, vi } from "vitest";
import { SYSTEM_PROMPT } from "@/lib/mothership/lore";
import { DEFAULT_WORKERS_AI_MODEL, streamWorkersAi } from "@/lib/mothership/workers-ai";

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  return out;
}

describe("streamWorkersAi", () => {
  it("sends the system prompt intact and parses a realistic SSE byte stream", async () => {
    const sse = 'data: {"response":"Cadet, the box is on Earth."}\n\ndata: [DONE]\n';
    const run = vi.fn(async () => {
      return new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse));
          controller.close();
        },
      });
    });

    const stream = await streamWorkersAi({
      ai: { run },
      messages: [{ role: "user", content: "hello" }],
      instructions: SYSTEM_PROMPT,
    });

    expect(run).toHaveBeenCalledTimes(1);
    const [model, input] = run.mock.calls[0] as unknown as [string, { messages: { role: string; content: string }[] }];
    expect(model).toBe(DEFAULT_WORKERS_AI_MODEL);
    expect(input.messages[0]).toEqual({ role: "system", content: SYSTEM_PROMPT });
    expect(input.messages[0]?.content).toContain("You are the Archivist of the Mothership");
    expect(input.messages[0]?.content).toContain("Call the visitor \"Cadet\"");
    expect(await readAll(stream)).toBe("Cadet, the box is on Earth.");
  });
});
