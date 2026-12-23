"use client";

import { useState, type FormEvent } from "react";
import {
  NEWSLETTER_LABEL,
  UNSUBSCRIBE_REASONS,
  type UnsubscribeNewsletter,
  type UnsubscribeReason,
} from "@/lib/subscribe/unsubscribe-copy";
import type { UnsubscribePageState } from "@/lib/subscribe/unsubscribe";

type DoneState = {
  email: string;
  newsletter: UnsubscribeNewsletter;
  source: UnsubscribePageState["source"];
  alreadyUnsubscribed: boolean;
  feedbackToken: string;
  preview: boolean;
};

async function postJson(path: string, body: unknown): Promise<{ ok: boolean; error?: string; [key: string]: unknown }> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Something went wrong. Try again in a moment." };
  }
  return payload as { ok: boolean; error?: string; [key: string]: unknown };
}

export function UnsubscribeApp({ initial }: { initial: UnsubscribePageState }) {
  const [done, setDone] = useState<DoneState | null>(
    initial.screen === "feedback"
      ? {
          email: initial.email,
          newsletter: initial.newsletter,
          source: initial.source,
          alreadyUnsubscribed: false,
          feedbackToken: "preview",
          preview: true,
        }
      : null,
  );

  if (done) return <FeedbackScreen done={done} />;
  if (initial.screen === "request") return <RequestLinkForm initial={initial} />;
  if (initial.screen === "feedback") {
    return (
      <FeedbackScreen
        done={{
          email: initial.email,
          newsletter: initial.newsletter,
          source: initial.source,
          alreadyUnsubscribed: false,
          feedbackToken: "preview",
          preview: true,
        }}
      />
    );
  }
  return <ConfirmScreen initial={initial} onDone={setDone} />;
}

function ConfirmScreen({
  initial,
  onDone,
}: {
  initial: Extract<UnsubscribePageState, { screen: "confirm" }>;
  onDone: (done: DoneState) => void;
}) {
  const [unsubscribeAll, setUnsubscribeAll] = useState(initial.newsletter === "all");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = NEWSLETTER_LABEL[unsubscribeAll ? "all" : initial.newsletter];

  async function confirm() {
    setSending(true);
    setError(null);
    if (initial.preview) {
      onDone({
        email: initial.email,
        newsletter: unsubscribeAll ? "all" : initial.newsletter,
        source: initial.source,
        alreadyUnsubscribed: false,
        feedbackToken: "preview",
        preview: true,
      });
      return;
    }
    const result = await postJson("/api/unsubscribe", {
      email: initial.email,
      newsletter: initial.newsletter,
      token: initial.token,
      source: initial.source,
      unsubscribeAll,
    });
    setSending(false);
    if (!result.ok) {
      setError(typeof result.error === "string" ? result.error : "We could not unsubscribe you just now.");
      return;
    }
    onDone({
      email: initial.email,
      newsletter: (result.newsletter === "all" || result.newsletter === "arw" || result.newsletter === "rnr"
        ? result.newsletter
        : unsubscribeAll
          ? "all"
          : initial.newsletter) as UnsubscribeNewsletter,
      source: initial.source,
      alreadyUnsubscribed: result.alreadyUnsubscribed === true,
      feedbackToken: typeof result.feedbackToken === "string" ? result.feedbackToken : "",
      preview: false,
    });
  }

  return (
    <div className="unsub">
      <p>
        This will unsubscribe <strong>{initial.email}</strong> from {label}.
        Nothing changes until you press the button.
      </p>
      {initial.newsletter !== "all" ? (
        <label className="unsub-all">
          <input
            type="checkbox"
            checked={unsubscribeAll}
            onChange={(event) => setUnsubscribeAll(event.target.checked)}
          />
          <span>Unsubscribe from all Rewind newsletters</span>
        </label>
      ) : null}
      <p>
        <button type="button" className="plain-term-button" disabled={sending} onClick={() => void confirm()}>
          {sending ? "Unsubscribing…" : "Confirm unsubscribe"}
        </button>
      </p>
      {unsubscribeAll && initial.newsletter !== "all" ? (
        <p className="unsub-fine">You will leave {label}.</p>
      ) : null}
      {error ? <p className="unsub-error">{error}</p> : null}
    </div>
  );
}

function RequestLinkForm({ initial }: { initial: Extract<UnsubscribePageState, { screen: "request" }> }) {
  const [email, setEmail] = useState(initial.email);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    const result = await postJson("/api/unsubscribe/request-link", {
      email,
      newsletter: initial.newsletter,
    });
    setSending(false);
    if (!result.ok) {
      setError(typeof result.error === "string" ? result.error : "We could not send that email just now.");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="unsub">
        <p>If that address is on a Rewind list, we just sent an unsubscribe link. Check your inbox.</p>
        <p className="unsub-fine">The link opens a confirmation screen. Nothing is unsubscribed until you press the button.</p>
      </div>
    );
  }

  const heading =
    initial.reason === "expired"
      ? "That unsubscribe link has expired."
      : initial.reason === "invalid"
        ? "That unsubscribe link is not valid."
        : "Need an unsubscribe link?";

  return (
    <form className="unsub" onSubmit={(event) => void submit(event)}>
      <p>{heading} Enter the address you subscribed with and we will email you a signed link.</p>
      <label className="unsub-field">
        <span>Email</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <p>
        <button type="submit" className="plain-term-button" disabled={sending}>
          {sending ? "Sending…" : "Email me an unsubscribe link"}
        </button>
      </p>
      {error ? <p className="unsub-error">{error}</p> : null}
    </form>
  );
}

function FeedbackScreen({ done }: { done: DoneState }) {
  const [reason, setReason] = useState<UnsubscribeReason | "">("");
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);
  const label = NEWSLETTER_LABEL[done.newsletter];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason) {
      setError("Pick a reason, or skip this question.");
      return;
    }
    setSending(true);
    setError(null);
    if (done.preview) {
      setThanks(true);
      setSending(false);
      return;
    }
    const result = await postJson("/api/unsubscribe/feedback", {
      email: done.email,
      newsletter: done.newsletter,
      source: done.source,
      reason,
      comment,
      feedbackToken: done.feedbackToken,
    });
    setSending(false);
    if (!result.ok) {
      setError(typeof result.error === "string" ? result.error : "We could not save that just now.");
      return;
    }
    setThanks(true);
  }

  return (
    <div className="unsub">
      <p>
        {done.alreadyUnsubscribed
          ? `You're already unsubscribed from ${label}.`
          : `You're unsubscribed from ${label}.`}
      </p>
      <p className="unsub-fine">No further action is required.</p>

      {thanks ? (
        <div className="unsub-card">
          <p>Thanks — that helps us make the newsletters better.</p>
        </div>
      ) : (
        <form className="unsub-card" onSubmit={(event) => void submit(event)}>
          <p className="unsub-kicker">Optional</p>
          <p>Quick question — mind sharing why you&apos;re leaving?</p>
          <div className="unsub-pills" role="radiogroup" aria-label="Why you're leaving">
            {UNSUBSCRIBE_REASONS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={reason === option}
                className={reason === option ? "is-on" : undefined}
                onClick={() => setReason(option)}
              >
                {option}
              </button>
            ))}
          </div>
          <label className="unsub-field">
            <span>Anything else we could do better? (optional)</span>
            <textarea
              name="comment"
              rows={4}
              maxLength={2000}
              placeholder="Anything else we could do better? (optional)"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </label>
          <p>
            <button type="submit" className="plain-term-button" disabled={sending}>
              {sending ? "Sending…" : "Send feedback"}
            </button>
          </p>
          {error ? <p className="unsub-error">{error}</p> : null}
        </form>
      )}
    </div>
  );
}
