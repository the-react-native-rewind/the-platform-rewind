import { providerRequest, readProviderMessage } from "@/lib/subscribe/http";
import type { UnsubscribeNewsletter } from "@/lib/subscribe/unsubscribe-copy";

const RNR_TOPIC_FALLBACK = "0454e293-d005-4eb4-ab4b-64673ac45b67";
const ARW_TOPIC_FALLBACK = "a3ad9e54-8a51-4332-b50a-5014e5ab2fbe";

export type UnsubscribeResendResult =
  | { configured: false }
  | { configured: true; ok: true; alreadyUnsubscribed: boolean; preview?: boolean }
  | { configured: true; ok: false; error: string };

type ListConfig = {
  apiKey: string;
  rnrSegmentId: string;
  arwSegmentId: string;
  rnrTopicId: string;
  arwTopicId: string;
};

function bearer(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function resendConfig(env: NodeJS.ProcessEnv = process.env): ListConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    rnrSegmentId: env.RESEND_REACT_NATIVE_SEGMENT_ID?.trim() ?? "",
    arwSegmentId: env.RESEND_AGENTIC_SEGMENT_ID?.trim() ?? "",
    rnrTopicId: env.RESEND_REACT_NATIVE_TOPIC_ID?.trim() || RNR_TOPIC_FALLBACK,
    arwTopicId: env.RESEND_AGENTIC_TOPIC_ID?.trim() || ARW_TOPIC_FALLBACK,
  };
}

function targets(newsletter: UnsubscribeNewsletter, unsubscribeAll: boolean): Array<"rnr" | "arw"> {
  if (unsubscribeAll || newsletter === "all") return ["rnr", "arw"];
  return [newsletter];
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function contactTopics(
  apiKey: string,
  email: string,
): Promise<{ status: number; topics: Array<{ id: string; subscription: string }> }> {
  const response = await providerRequest(
    `https://api.resend.com/contacts/${encodeURIComponent(email)}/topics`,
    { method: "GET", headers: bearer(apiKey) },
  );
  const body = parseJson(response.text);
  const rows = Array.isArray(body?.data) ? body.data : [];
  const topics = rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as Record<string, unknown>;
    if (typeof record.id !== "string" || typeof record.subscription !== "string") return [];
    return [{ id: record.id, subscription: record.subscription }];
  });
  return { status: response.status, topics };
}

async function alreadyOptedOut(
  config: ListConfig,
  email: string,
  lists: Array<"rnr" | "arw">,
): Promise<boolean> {
  try {
    const { status, topics } = await contactTopics(config.apiKey, email);
    if (status === 404) return true;
    if (status < 200 || status >= 300) return false;
    return lists.every((list) => {
      const topicId = list === "rnr" ? config.rnrTopicId : config.arwTopicId;
      const row = topics.find((topic) => topic.id === topicId);
      return !row || row.subscription === "opt_out";
    });
  } catch {
    return false;
  }
}

async function optOutTopics(config: ListConfig, email: string, lists: Array<"rnr" | "arw">): Promise<string | null> {
  const topics = lists.map((list) => ({
    id: list === "rnr" ? config.rnrTopicId : config.arwTopicId,
    subscription: "opt_out" as const,
  }));
  const updated = await providerRequest(
    `https://api.resend.com/contacts/${encodeURIComponent(email)}/topics`,
    { method: "PATCH", headers: bearer(config.apiKey), body: JSON.stringify(topics) },
  );
  if (updated.status === 404) return null;
  if (updated.status >= 200 && updated.status < 300) return null;
  return readProviderMessage(updated.text, "Resend could not update topic preferences.");
}

async function removeFromSegment(apiKey: string, email: string, segmentId: string): Promise<string | null> {
  if (!segmentId) return null;
  const removed = await providerRequest(
    `https://api.resend.com/contacts/${encodeURIComponent(email)}/segments/${encodeURIComponent(segmentId)}`,
    { method: "DELETE", headers: bearer(apiKey) },
  );
  if (removed.status === 404) return null;
  if (removed.status >= 200 && removed.status < 300) return null;
  return readProviderMessage(removed.text, "Resend could not remove this address from the segment.");
}

/**
 * Opt the address out of the requested newsletter topics and segments.
 * Never sets Resend's global `unsubscribed` flag, so a later resubscribe still works.
 */
export async function unsubscribeResendContact(
  email: string,
  newsletter: UnsubscribeNewsletter,
  unsubscribeAll: boolean,
  env: NodeJS.ProcessEnv = process.env,
): Promise<UnsubscribeResendResult> {
  const config = resendConfig(env);
  if (!config) {
    if (env.VERCEL_ENV === "production") return { configured: false };
    console.info("[platform-rewind] mock unsubscribe");
    return { configured: true, ok: true, alreadyUnsubscribed: false, preview: true };
  }

  const lists = targets(newsletter, unsubscribeAll);
  try {
    const alreadyUnsubscribed = await alreadyOptedOut(config, email, lists);
    const topicError = await optOutTopics(config, email, lists);
    if (topicError) return { configured: true, ok: false, error: topicError };

    for (const list of lists) {
      const segmentId = list === "rnr" ? config.rnrSegmentId : config.arwSegmentId;
      const segmentError = await removeFromSegment(config.apiKey, email, segmentId);
      if (segmentError) return { configured: true, ok: false, error: segmentError };
    }

    return { configured: true, ok: true, alreadyUnsubscribed };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Resend could not unsubscribe this address.";
    return { configured: true, ok: false, error: message };
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Whether the address is a Resend contact. Never throws. */
export async function resendContactExists(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<"yes" | "no" | "unconfigured" | "error"> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) return "unconfigured";
  try {
    const found = await providerRequest(`https://api.resend.com/contacts/${encodeURIComponent(email)}`, {
      method: "GET",
      headers: bearer(apiKey),
    });
    if (found.status >= 200 && found.status < 300) return "yes";
    if (found.status === 404) return "no";
    return "error";
  } catch {
    return "error";
  }
}

export function unsubscribeFromAddress(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.UNSUBSCRIBE_FROM?.trim() || env.CONFIRM_FROM?.trim() || null;
}

export async function sendUnsubscribeLinkEmail(options: {
  email: string;
  newsletterName: string;
  link: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ configured: false } | { configured: true; ok: true; preview?: boolean } | { configured: true; ok: false; error: string }> {
  const env = options.env ?? process.env;
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = unsubscribeFromAddress(env);
  if (!apiKey || !from) {
    if (env.VERCEL_ENV === "production") return { configured: false };
    console.info("[platform-rewind] mock unsubscribe link email");
    return { configured: true, ok: true, preview: true };
  }

  try {
    const sent = await providerRequest("https://api.resend.com/emails", {
      method: "POST",
      headers: bearer(apiKey),
      body: JSON.stringify({
        from,
        to: [options.email],
        subject: `Unsubscribe from ${options.newsletterName}`,
        text: [
          `Someone, hopefully you, asked to unsubscribe ${options.email} from ${options.newsletterName}.`,
          "",
          `Open this link and press Confirm unsubscribe: ${options.link}`,
          "",
          "The link works for 7 days. If this wasn't you, ignore this email and nothing happens.",
        ].join("\n"),
        html: `<p>Someone, hopefully you, asked to unsubscribe <strong>${escapeHtml(options.email)}</strong> from <strong>${escapeHtml(options.newsletterName)}</strong>.</p><p><a href="${escapeHtml(options.link)}">Confirm unsubscribe</a></p><p style="color:#666;font-size:13px">The link works for 7 days. If this wasn't you, ignore this email and nothing happens.</p>`,
      }),
    });
    if (sent.status >= 200 && sent.status < 300) return { configured: true, ok: true };
    return {
      configured: true,
      ok: false,
      error: readProviderMessage(sent.text, "Resend could not send the unsubscribe email."),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Resend could not send the unsubscribe email.";
    return { configured: true, ok: false, error: message };
  }
}
