import { describe, expect, it } from "vitest";
import { workersAiTextStream } from "@/lib/mothership/workers-ai";

function streamOf(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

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

describe("workersAiTextStream", () => {
  it("reads Workers AI response chunks and OpenAI-style deltas", async () => {
    const sse = [
      'data: {"response":"Hello "}',
      'data: {"choices":[{"delta":{"content":"Cadet."}}]}',
      "data: [DONE]",
      "",
    ].join("\n");
    expect(await readAll(workersAiTextStream(streamOf(sse)))).toBe("Hello Cadet.");
  });
});
