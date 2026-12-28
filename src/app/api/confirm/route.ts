import { verifyConfirmToken } from "@/lib/subscribe/confirm";
import { captureNewsletterConfirmed, fallbackDistinctId } from "@/lib/newsletter-confirmed";
import { sendRawlyticsWebhook } from "@/lib/rawlytics-server";
import { confirmResendContact } from "@/lib/subscribe/providers";
import { siteUrl } from "@/lib/subscribe/site";
import { redactEmail } from "@/lib/email";
import { isCrossSite, readCappedBody } from "@/lib/http/request";
import { issueAccess } from "@/lib/rewind/access";

function done(status: "ok" | "expired" | "invalid" | "error") {
  // The origin comes from configuration, not from the Host header.
  return Response.redirect(`${siteUrl()}/confirmed/${status}`, 303);
}

/**
 * A GET never confirms. Mail scanners open links on their own, so a GET (links from the
 * earliest emails) only forwards to the page with the Confirm button. The token moves
 * into the #fragment there, which browsers never send to the server.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!token || token.length > 1024) return done("invalid");
  return Response.redirect(`${siteUrl()}/confirmed/pending#token=${encodeURIComponent(token)}`, 303);
}

/**
 * The Confirm button on /confirmed/pending posts the token here. A valid, unexpired token
 * adds the address to the Resend segment. Nothing is written before this.
 */
export async function POST(request: Request) {
  if (isCrossSite(request)) return new Response("Cross-site requests are not allowed.", { status: 403 });

  // The form posts application/x-www-form-urlencoded. Read at most 2 KB of it.
  const raw = await readCappedBody(request);
  if (raw === "too-large") return done("invalid");
  const token = new URLSearchParams(raw).get("token") ?? "";

  const secret = process.env.CONFIRM_SECRET?.trim();
  if (!secret || !token) return done("invalid");

  const checked = verifyConfirmToken(secret, token);
  if (!checked.ok) return done(checked.reason);

  const outcome = await confirmResendContact(checked.newsletter, checked.email);
  if (!outcome.configured || !outcome.ok) {
    console.error(`[platform-rewind] confirm failed for ${redactEmail(checked.email)} (${checked.newsletter})`);
    return done("error");
  }

  console.info(`[platform-rewind] confirmed ${redactEmail(checked.email)} for ${checked.newsletter}`);
  try {
    await captureNewsletterConfirmed({
      email: checked.email,
      newsletter: checked.newsletter,
      analytics: checked.analytics,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error(
      `[platform-rewind] newsletter_confirmed was not recorded${message && !message.includes("@") ? `: ${message}` : ""}`,
    );
  }
  const analytics = checked.analytics;
  // Keyed with CONFIRM_SECRET; without a browser id or a usable key the event is skipped.
  // Confirmations are per newsletter. The keyed subscriber id lets a second click on
  // the same link collapse even when the token carries a PostHog distinct id.
  const subscriberId = fallbackDistinctId(checked.email, secret ?? "");
  const visitorId = analytics?.distinct_id || subscriberId;
  if (visitorId) try {
    await sendRawlyticsWebhook({
      event: "newsletter_confirmed",
      path: "/confirmed",
      visitor_id: visitorId,
      newsletter: checked.newsletter,
      ...(subscriberId ? { dedupe_key: `newsletter_confirmed:${subscriberId}:${checked.newsletter}` } : {}),
      ...(analytics?.utm_source ? { utm_source: analytics.utm_source } : {}),
      ...(analytics?.utm_medium ? { utm_medium: analytics.utm_medium } : {}),
      ...(analytics?.utm_campaign ? { utm_campaign: analytics.utm_campaign } : {}),
      ...(analytics?.utm_content ? { utm_content: analytics.utm_content } : {}),
      ...(analytics?.ref_host ? { ref_host: analytics.ref_host } : {}),
      ...(analytics?.landing_path ? { landing_path: analytics.landing_path } : {}),
      ...(analytics?.signup_location ? { signup_location: analytics.signup_location } : {}),
    });
  } catch {
    // A webhook failure must not change the confirmation redirect.
  }
  // Confirmed: this is where the chat's access token is minted. It rides in the #fragment, so it
  // never reaches a server log, and /confirmed/ok stores it for the game.
  const access = issueAccess("site", [checked.newsletter]);
  return Response.redirect(`${siteUrl()}/confirmed/ok#access=${encodeURIComponent(access)}`, 303);
}
