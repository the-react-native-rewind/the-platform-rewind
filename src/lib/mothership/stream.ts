const encoder = new TextEncoder();

export function isReadableByteStream(value: unknown): value is ReadableStream<Uint8Array> {
  return Boolean(value && typeof value === "object" && typeof (value as ReadableStream).getReader === "function");
}

function looksLikeSse(text: string): boolean {
  return /^\s*(?:data:|event:|:)/.test(text) || text.includes("\ndata:");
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

/** Turns a Workers AI SSE byte stream into plain UTF-8 text chunks. */
export function workersAiTextStream(source: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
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
        const tail = `${buffer}${decoder.decode()}`.trim();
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

/**
 * Normalises a model source into the plain text byte stream the UI reads.
 * A ReadableStream is checked first: in this runtime it is also async-iterable,
 * and encoding those byte chunks would emit comma-joined numbers.
 */
export async function plainTextFromModelSource(
  source: AsyncIterable<string> | ReadableStream<Uint8Array>,
): Promise<ReadableStream<Uint8Array>> {
  if (isReadableByteStream(source)) {
    const reader = source.getReader();
    const first = await reader.read();
    const decoder = new TextDecoder();
    let pending = first.done || !first.value ? "" : decoder.decode(first.value, { stream: true });
    const rest = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (pending) {
          controller.enqueue(encoder.encode(pending));
          pending = "";
          return;
        }
        const next = await reader.read();
        if (next.done) {
          const tail = decoder.decode();
          if (tail) controller.enqueue(encoder.encode(tail));
          controller.close();
          return;
        }
        if (next.value?.byteLength) controller.enqueue(next.value);
      },
      cancel() {
        return reader.cancel();
      },
    });
    return looksLikeSse(pending) ? workersAiTextStream(rest) : rest;
  }

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for await (const part of source) {
        if (!part) continue;
        controller.enqueue(encoder.encode(part));
      }
      controller.close();
    },
  });
}
