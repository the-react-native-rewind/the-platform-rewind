import { describe, expect, it } from "vitest";
import { plainTextFromModelSource, workersAiTextStream } from "@/lib/mothership/stream";

function streamOfBytes(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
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
  return out + decoder.decode();
}

describe("plainTextFromModelSource", () => {
  it("reads a realistic Workers AI SSE byte stream as plain text", async () => {
    const sse = [
      'data: {"response":"We "}\n',
      'data: {"choices":[{"delta":{"content":"see you, Cadet."}}]}\n',
      "data: [DONE]\n",
    ].join("");
    const bytes = new TextEncoder().encode(sse);
    const source = streamOfBytes([bytes.slice(0, 12), bytes.slice(12)]);
    expect(await readAll(await plainTextFromModelSource(source))).toBe("We see you, Cadet.");
  });

  it("passes through a plain UTF-8 byte stream without comma-joining bytes", async () => {
    const text = "We have observed the room, Cadet.";
    const source = streamOfBytes([new TextEncoder().encode(text)]);
    const out = await readAll(await plainTextFromModelSource(source));
    expect(out).toBe(text);
    expect(out).not.toMatch(/^\d+(,\d+)+$/);
  });

  it("still reads an async iterable of strings", async () => {
    async function* parts() {
      yield "From ";
      yield "the model.";
    }
    expect(await readAll(await plainTextFromModelSource(parts()))).toBe("From the model.");
  });
});

describe("workersAiTextStream", () => {
  it("reads Workers AI response chunks and OpenAI-style deltas", async () => {
    const sse = ['data: {"response":"Hello "}', 'data: {"choices":[{"delta":{"content":"Cadet."}}]}', "data: [DONE]", ""].join(
      "\n",
    );
    expect(await readAll(workersAiTextStream(streamOfBytes([new TextEncoder().encode(sse)])))).toBe("Hello Cadet.");
  });
});
