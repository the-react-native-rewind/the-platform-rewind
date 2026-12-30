export const MAX_TURNS = 12;
export const MAX_CHARS = 400;
export const CHAT_BODY_BYTES = 8 * 1024;

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Keeps the last turns, trims each one, and makes sure the history ends on the Cadet's message. */
export function cleanHistory(input: unknown): ChatMessage[] | null {
  if (!Array.isArray(input)) return null;
  const messages: ChatMessage[] = [];
  for (const item of input.slice(-MAX_TURNS)) {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim().slice(0, MAX_CHARS);
    if (text) messages.push({ role, content: text });
  }
  while (messages[0]?.role === "assistant") messages.shift();
  if (messages.length === 0 || messages[messages.length - 1]?.role !== "user") return null;
  return messages;
}

export const DEFAULT_MODEL = "google/gemini-2.5-flash-lite";

/** AI Gateway credentials: an API key, or a Vercel OIDC token (env, or the header Vercel adds at runtime). */
export function gatewayConfigured(request?: Request): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim() ||
      request?.headers.get("x-vercel-oidc-token")?.trim(),
  );
}

/** True when this process is running on Cloudflare (`DEPLOY_ENV` is set by Wrangler). */
export function onCloudflare(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.DEPLOY_ENV?.trim();
  return value === "production" || value === "preview" || value === "development";
}

/** Per instance, per UTC day. Over it, the script answers. The AI Gateway budget is the real cap. */
export function createDailyCounter(max: number) {
  let day = "";
  let count = 0;
  return {
    take(now: number = Date.now()): boolean {
      const today = new Date(now).toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        count = 0;
      }
      if (count >= max) return false;
      count += 1;
      return true;
    },
  };
}
