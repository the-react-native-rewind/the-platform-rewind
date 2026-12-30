import { normalizeEmail } from "@/lib/email";
import {
  isUnsubscribeNewsletter,
  UNSUBSCRIBE_SOURCES,
  type UnsubscribeNewsletter,
  type UnsubscribeSource,
} from "@/lib/subscribe/unsubscribe-copy";
import { verifyUnsubscribeTokenWithLegacy } from "@/lib/subscribe/legacy-unsubscribe";
import { unsubscribeSecret } from "@/lib/subscribe/unsubscribe-token";

export {
  NEWSLETTER_LABEL,
  SOURCE_LABEL,
  UNSUBSCRIBE_REASONS,
  UNSUBSCRIBE_SOURCES,
  isUnsubscribeReason,
  type UnsubscribeReason,
  type UnsubscribeSource,
} from "@/lib/subscribe/unsubscribe-copy";

export type UnsubscribeQuery = {
  n?: string | string[];
  e?: string | string[];
  t?: string | string[];
  s?: string | string[];
  preview?: string | string[];
};

export type UnsubscribePageState =
  | {
      screen: "confirm";
      email: string;
      newsletter: UnsubscribeNewsletter;
      token: string;
      source: UnsubscribeSource;
      preview: boolean;
    }
  | {
      screen: "feedback";
      email: string;
      newsletter: UnsubscribeNewsletter;
      source: UnsubscribeSource;
      preview: true;
    }
  | {
      screen: "request";
      email: string;
      newsletter: UnsubscribeNewsletter;
      source: UnsubscribeSource;
      reason: "missing" | "invalid" | "expired";
    };

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function parseUnsubscribeNewsletter(value: unknown): UnsubscribeNewsletter {
  if (typeof value !== "string") return "rnr";
  const trimmed = value.trim().toLowerCase();
  return isUnsubscribeNewsletter(trimmed) ? trimmed : "rnr";
}

export function parseUnsubscribeSource(value: unknown): UnsubscribeSource {
  if (typeof value !== "string") return "unknown";
  const trimmed = value.trim().toLowerCase();
  return (UNSUBSCRIBE_SOURCES as readonly string[]).includes(trimmed)
    ? (trimmed as UnsubscribeSource)
    : "unknown";
}

/** Preview screens are for local, `next start`, and Vercel preview — never production. */
export function unsubscribePreviewAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const deployed = env.DEPLOY_ENV?.trim() || env.VERCEL_ENV?.trim();
  return deployed !== "production" || env.NODE_ENV !== "production";
}

export async function inspectUnsubscribeRequest(
  query: UnsubscribeQuery,
  env: NodeJS.ProcessEnv = process.env,
  now: number | undefined = undefined,
  clientKey = "local",
): Promise<UnsubscribePageState> {
  const checkedAt = now ?? Date.now();
  const newsletter = parseUnsubscribeNewsletter(first(query.n) || "rnr");
  const source = parseUnsubscribeSource(first(query.s));
  const email = normalizeEmail(first(query.e)) ?? "";
  const token = first(query.t).trim();
  const preview = first(query.preview).trim().toLowerCase();

  if (unsubscribePreviewAllowed(env) && (preview === "confirm" || preview === "feedback")) {
    const previewEmail = email || "reader@example.com";
    if (preview === "feedback") {
      return { screen: "feedback", email: previewEmail, newsletter, source, preview: true };
    }
    return {
      screen: "confirm",
      email: previewEmail,
      newsletter,
      token: token || "preview",
      source,
      preview: true,
    };
  }

  if (!email || !token) {
    return { screen: "request", email, newsletter, source, reason: "missing" };
  }

  const secret = unsubscribeSecret(env);
  if (!secret) {
    return { screen: "request", email, newsletter, source, reason: "invalid" };
  }

  const checked = await verifyUnsubscribeTokenWithLegacy({
    secret,
    token,
    email,
    newsletter,
    clientKey,
    now: checkedAt,
    env,
  });
  if (!checked.ok) {
    return { screen: "request", email, newsletter, source, reason: checked.reason };
  }

  return {
    screen: "confirm",
    email: checked.email,
    newsletter,
    token,
    source,
    preview: false,
  };
}

export type { UnsubscribeNewsletter };
