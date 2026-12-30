import { hasSignupAnalytics, type SignupAnalytics } from "@/lib/attribution";
import { getNewsletter, type NewsletterId } from "@/lib/newsletters";
import { CONFIRM_TTL_MS, signConfirmToken } from "@/lib/subscribe/confirm";
import { providerRequest, ProviderRequestError, readProviderMessage } from "@/lib/subscribe/http";
import { createRateLimiter } from "@/lib/subscribe/rateLimit";
import { siteUrl } from "@/lib/subscribe/site";
import type { AdapterOutcome } from "@/lib/subscribe/types";
import { contactUnsubscribeToken, unsubscribeSecret } from "@/lib/subscribe/unsubscribe-token";

function bearer(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function failure(error: unknown, fallback: string): AdapterOutcome {
  if (error instanceof ProviderRequestError) {
    return { configured: true, ok: false, error: error.message };
  }
  return { configured: true, ok: false, error: fallback };
}

/**
 * The Agentic Rewind sends through Resend.
 * DNS on theagenticrewind.com points `links` at resend-dns.com and `send` at Amazon SES,
 * which is Resend's mail path. Their public form posts to `/api/subscribe` and expects
 * `{ delivery: "sent" | "demo" }`. The private repo was not readable from here, so the
 * adapter calls Resend's Contacts API directly: a segment id uses the current API, and
 * an audience id uses the legacy audiences endpoint.
 */
export async function subscribeAgentic(email: string, analytics?: SignupAnalytics): Promise<AdapterOutcome> {
  return requestResendConfirmation("agentic", email, analytics);
}

/**
 * One confirmation email per address per list every 10 minutes. Best effort and per
 * instance, like the IP limiter, but it stops the easy abuse of one request loop
 * mailing the same inbox over and over. Bounded: entries expire and at most 5,000
 * addresses are tracked. The Vercel WAF rule in the README is still required.
 */
const confirmCooldown = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 1, maxKeys: 5000 });

/** True when this address already got a confirmation for this list recently. */
function coolingDown(id: NewsletterId, email: string): boolean {
  if (!confirmCooldown.hit(`${id}:${email}`)) return false;
  // Answer exactly like a fresh send, so the response does not reveal who signed up.
  console.info(`[platform-rewind] confirmation cooldown for ${id}`);
  return true;
}

function resendList(id: NewsletterId): { apiKey: string; segmentId?: string; audienceId?: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  if (id === "agentic") {
    const segmentId = process.env.RESEND_AGENTIC_SEGMENT_ID?.trim();
    const audienceId = process.env.RESEND_AGENTIC_AUDIENCE_ID?.trim();
    return segmentId || audienceId ? { apiKey, segmentId, audienceId } : null;
  }
  const segmentId = process.env.RESEND_REACT_NATIVE_SEGMENT_ID?.trim();
  return segmentId ? { apiKey, segmentId } : null;
}

/**
 * Resend has no "unconfirmed" contact state, so double opt-in is ours. Signing up only
 * sends a confirmation email carrying an HMAC-signed, expiring link. The contact is
 * created in the segment by `confirmResendContact`, after the link is clicked.
 */
async function requestResendConfirmation(
  id: NewsletterId,
  email: string,
  analytics?: SignupAnalytics,
): Promise<AdapterOutcome> {
  const list = resendList(id);
  if (!list) return { configured: false };

  const secret = process.env.CONFIRM_SECRET?.trim();
  const from = process.env.CONFIRM_FROM?.trim();
  if (!secret || !from) {
    // Without these the confirmation email cannot be sent. Never fall back to adding the
    // contact directly, because that would skip the opt-in.
    console.error("[platform-rewind] CONFIRM_SECRET and CONFIRM_FROM are both needed for Resend signups");
    return { configured: false };
  }

  if (coolingDown(id, email)) return { configured: true, ok: true, confirmation: "email" };

  const newsletter = getNewsletter(id);
  const token = signConfirmToken(
    secret,
    email,
    id,
    Date.now(),
    CONFIRM_TTL_MS,
    hasSignupAnalytics(analytics) ? analytics : undefined,
  );
  // A page with a Confirm button, not the API, so link scanners do not confirm. The token is in
  // the #fragment, which is never sent to the server and so never lands in request logs.
  const link = `${siteUrl()}/confirmed/pending#token=${encodeURIComponent(token)}`;

  try {
    const sent = await providerRequest("https://api.resend.com/emails", {
      method: "POST",
      headers: bearer(list.apiKey),
      body: JSON.stringify({
        from,
        to: [email],
        subject: `Confirm your subscription to ${newsletter.name}`,
        text: [
          `Someone, hopefully you, asked to get ${newsletter.name}.`,
          "",
          `Confirm here: ${link}`,
          "",
          "The link works for 24 hours. If this wasn't you, ignore this email and nothing happens.",
        ].join("\n"),
        html: `<p>Someone, hopefully you, asked to get <strong>${newsletter.name}</strong>.</p><p><a href="${link}">Confirm my subscription</a></p><p style="color:#666;font-size:13px">The link works for 24 hours. If this wasn't you, ignore this email and nothing happens.</p>`,
      }),
    });
    if (sent.status >= 200 && sent.status < 300) {
      return { configured: true, ok: true, confirmation: "email" };
    }
    return {
      configured: true,
      ok: false,
      error: readProviderMessage(sent.text, "Resend could not send the confirmation email."),
    };
  } catch (error) {
    return failure(error, "Resend could not send the confirmation email.");
  }
}

/** Called by /api/confirm once a valid link is clicked. Adds the contact to the list. */
export async function confirmResendContact(id: NewsletterId, email: string): Promise<AdapterOutcome> {
  const list = resendList(id);
  if (!list) return { configured: false };
  try {
    if (list.segmentId) return await createResendContact(list.apiKey, email, list.segmentId);
    if (list.audienceId) return await createLegacyAudienceContact(list.apiKey, email, list.audienceId);
    return { configured: false };
  } catch (error) {
    return failure(error, "Resend could not add this address.");
  }
}

function unsubscribeTokenProperties(email: string): { unsubscribe_token: string } | null {
  const secret = unsubscribeSecret();
  if (!secret) return null;
  return { unsubscribe_token: contactUnsubscribeToken(secret, email) };
}

function existingUnsubscribeToken(text: string): string | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    const properties = record.properties;
    if (!properties || typeof properties !== "object") return null;
    const value = (properties as Record<string, unknown>).unsubscribe_token;
    if (typeof value === "string") return value.trim() || null;
    if (value && typeof value === "object" && typeof (value as { value?: unknown }).value === "string") {
      return (value as { value: string }).value.trim() || null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Existing contacts keep a non-empty unsubscribe_token. Write only when it is
 * missing. Skip on lookup errors other than not-found. Never fail confirmation.
 */
async function stampUnsubscribeToken(
  apiKey: string,
  email: string,
  properties: { unsubscribe_token: string },
): Promise<void> {
  try {
    const existing = await providerRequest(`https://api.resend.com/contacts/${encodeURIComponent(email)}`, {
      method: "GET",
      headers: bearer(apiKey),
    });
    if (existing.status === 404) return;
    if (existing.status < 200 || existing.status >= 300) {
      console.warn("[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact");
      return;
    }
    if (existingUnsubscribeToken(existing.text)) return;

    const patched = await providerRequest(`https://api.resend.com/contacts/${encodeURIComponent(email)}`, {
      method: "PATCH",
      headers: bearer(apiKey),
      body: JSON.stringify({ properties }),
    });
    if (patched.status < 200 || patched.status >= 300) {
      console.warn("[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact");
    }
  } catch {
    console.warn("[platform-rewind] Resend could not stamp unsubscribe_token on an existing contact");
  }
}

async function createResendContact(
  apiKey: string,
  email: string,
  segmentId: string,
): Promise<AdapterOutcome> {
  const properties = unsubscribeTokenProperties(email);
  const created = await providerRequest("https://api.resend.com/contacts", {
    method: "POST",
    headers: bearer(apiKey),
    body: JSON.stringify({
      email,
      unsubscribed: false,
      segments: [{ id: segmentId }],
      ...(properties ? { properties } : {}),
    }),
  });

  if (created.status >= 200 && created.status < 300) {
    return { configured: true, ok: true };
  }

  if (created.status === 409) {
    const added = await providerRequest(
      `https://api.resend.com/contacts/${encodeURIComponent(email)}/segments/${encodeURIComponent(segmentId)}`,
      { method: "POST", headers: bearer(apiKey) },
    );
    if (added.status >= 200 && added.status < 300) {
      if (properties) await stampUnsubscribeToken(apiKey, email, properties);
      return { configured: true, ok: true };
    }
    return {
      configured: true,
      ok: false,
      error: readProviderMessage(added.text, "Resend could not add this address to the segment."),
    };
  }

  return {
    configured: true,
    ok: false,
    error: readProviderMessage(created.text, "Resend could not add this address."),
  };
}

async function createLegacyAudienceContact(
  apiKey: string,
  email: string,
  audienceId: string,
): Promise<AdapterOutcome> {
  const created = await providerRequest(
    `https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`,
    {
      method: "POST",
      headers: bearer(apiKey),
      body: JSON.stringify({ email, unsubscribed: false }),
    },
  );

  if ((created.status >= 200 && created.status < 300) || created.status === 409) {
    return { configured: true, ok: true };
  }

  return {
    configured: true,
    ok: false,
    error: readProviderMessage(created.text, "Resend could not add this address."),
  };
}

/**
 * The React Native Rewind site is a Next.js app in front of Strapi Cloud
 * (`studio.thereactnativerewind.com`). Issues and events are public Strapi
 * collections. Subscriber-shaped routes are not: the names we probed return 404,
 * so the list itself is not a public Strapi collection.
 *
 * The mailing domain is MailerLite (`_spf.mlsend.com` and a MailerLite site
 * verification on thereactnativerewind.com). The public form posts to
 * `/api/subscribe` and, on a bad address, answers "Error subscribing to mailing list".
 * MailerLite is the adapter that actually puts someone on the list.
 *
 * If MailerLite credentials are absent and Strapi credentials are present, we write
 * a subscriber document instead. That path is for a collection you know exists.
 */
export async function subscribeReactNative(email: string, analytics?: SignupAnalytics): Promise<AdapterOutcome> {
  const mailerLiteKey = process.env.MAILERLITE_API_KEY?.trim();
  if (mailerLiteKey) {
    try {
      return await createMailerLiteSubscriber(mailerLiteKey, email);
    } catch (error) {
      return failure(error, "MailerLite could not add this address.");
    }
  }

  // The Resend account also holds a "The React Native Rewind" segment. When MailerLite
  // is not configured, a Resend key plus that segment id (and the confirm settings) is enough.
  if (resendList("react-native")) {
    return requestResendConfirmation("react-native", email, analytics);
  }

  const strapiUrl = process.env.STRAPI_URL?.trim();
  const strapiToken = process.env.STRAPI_API_TOKEN?.trim();
  if (strapiUrl && strapiToken) {
    try {
      return await createStrapiSubscriber(strapiUrl, strapiToken, email);
    } catch (error) {
      return failure(error, "Strapi could not store this address.");
    }
  }

  return { configured: false };
}

async function createMailerLiteSubscriber(apiKey: string, email: string): Promise<AdapterOutcome> {
  const groupId = process.env.MAILERLITE_GROUP_ID?.trim();
  // "unconfirmed" makes MailerLite send its own double opt-in email (the account's
  // double opt-in setting must be on). MAILERLITE_STATUS can override it.
  const status = process.env.MAILERLITE_STATUS?.trim() || "unconfirmed";
  if (status === "unconfirmed" && coolingDown("react-native", email)) {
    return { configured: true, ok: true, confirmation: "email" };
  }
  const payload: Record<string, unknown> = { email, status };
  if (groupId) {
    payload.groups = [groupId];
  }

  const created = await providerRequest("https://connect.mailerlite.com/api/subscribers", {
    method: "POST",
    headers: bearer(apiKey),
    body: JSON.stringify(payload),
  });

  if (created.status >= 200 && created.status < 300) {
    return { configured: true, ok: true, confirmation: status === "unconfirmed" ? "email" : undefined };
  }

  return {
    configured: true,
    ok: false,
    error: readProviderMessage(created.text, "MailerLite could not add this address."),
  };
}

async function createStrapiSubscriber(
  baseUrl: string,
  token: string,
  email: string,
): Promise<AdapterOutcome> {
  const path = process.env.STRAPI_SUBSCRIBERS_PATH?.trim() || "/api/subscribers";
  const field = process.env.STRAPI_EMAIL_FIELD?.trim() || "email";
  const url = `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

  const created = await providerRequest(url, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      data: {
        [field]: email,
        source: "platform-rewind",
      },
    }),
  });

  if (created.status >= 200 && created.status < 300) {
    return { configured: true, ok: true };
  }

  return {
    configured: true,
    ok: false,
    error: readProviderMessage(created.text, "Strapi could not store this address."),
  };
}
