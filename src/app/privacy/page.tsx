import type { Metadata } from "next";
import Link from "next/link";
import { HallwayScene } from "./HallwayScene";

const RAWLYTICS_OPTOUT = "https://t.theplatformrewind.com/optout";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What The Platform Rewind measures, stores, and how to opt out of audience measurement.",
};

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <HallwayScene />
      <article className="privacy-panel">
        <p className="privacy-brand">
          <Link href="/">The Platform Rewind</Link>
        </p>
        <h1>Privacy Policy</h1>
        <p className="privacy-updated">Last updated: 28 December 2026</p>
        <p>
          This page says what this site measures, what it stores, and how to change your mind. The room, the
          newsletters, and the forms on this domain are run by The Platform Rewind.
        </p>

        <h2>Newsletters</h2>
        <p>
          If you subscribe, we send your email address to the list for The React Native Rewind (MailerLite, or
          Resend when that list is configured that way) and The Agentic Rewind (Resend). Each list uses double
          opt-in: you are not added until you confirm. We also store how you arrived: campaign parameters
          (utm_source, utm_medium, utm_campaign, utm_content), the referring site, the first page you landed on,
          and where on the site the form was. An anonymous analytics id can travel with the confirmation so a
          confirmed signup can be tied to the earlier visit. The email address itself is not sent to analytics.
        </p>

        <h2>Join and score forms</h2>
        <p>
          The WhatsApp application at /join asks for your name, email address, workplace, role, city, country,
          what you are working on, and a few multiple-choice answers. The AI Readiness Score at /score asks for
          your first name, email address, phone number, optional website and Instagram, and the quiz answers.
          Those answers are stored so we can review the application or send the score. Analytics events for
          those funnels record step names and status codes. They do not include the email, name, phone number,
          or free-text answers.
        </p>

        <h2>Unsubscribe</h2>
        <p>
          An unsubscribe link can take you off one list or both. Optional feedback stores the reason you pick
          and any comment you write. The analytics event for that feedback records the reason, the list, and
          the source of the link. It does not include the email address or the comment.
        </p>

        <h2>PostHog</h2>
        <p>
          Product analytics run on PostHog, hosted in the EU. The default API host is https://eu.i.posthog.com.
          We do not call identify, and we do not create a person profile from your email. Page views are
          recorded with the page path. Session replay is not turned on in this site&apos;s PostHog setup. When
          the project key is unset, PostHog stays off.
        </p>

        <h2>Rawlytics</h2>
        <p>
          We use Rawlytics, a first-party cookieless audience-measurement tool hosted on our Cloudflare
          account. It records page pathnames, referrer hostnames, country, device/browser/OS, and a daily
          anonymous hash. It does not use tracking cookies, does not store raw IP addresses, city, query
          strings, full referrer URLs, clicked text, link URLs, or raw error messages. Raw events are deleted
          after 30 days. Anonymous daily totals are deleted after 25 months. Data is used only to measure this
          site&apos;s audience and is not sold or combined with other sites. You can opt out at{" "}
          <a href={RAWLYTICS_OPTOUT}>{RAWLYTICS_OPTOUT}</a>.
        </p>

        <h2>On this device</h2>
        <p>
          The game stores progress, mute, and a chat access token in local storage under tpr.v1. First-touch
          campaign parameters are stored in session storage and local storage under prw_attr. Those entries
          stay on this device. They are not advertising cookies.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about this page:{" "}
          <a href="mailto:newsletter@thereactnativerewind.com">newsletter@thereactnativerewind.com</a>.
        </p>

        <p className="privacy-back">
          <Link href="/">Back to the room</Link>
        </p>
      </article>
    </main>
  );
}
