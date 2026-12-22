"use client";

import { useState, type FormEvent } from "react";
import { signup } from "@/game/api";
import { NEWSLETTER_OPTIONS, initialLists, validateQuickSignup } from "@/game/quickSignup";
import { readGame, updateGame } from "@/game/store";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "done"; lines: string[] } | { kind: "error"; text: string };

/**
 * The HUD's signup form: one email, two boxes, one button. Same endpoint, honeypot and double opt-in
 * as the terminal; it only skips the adventure. Escape and the backdrop close it (Game handles Escape
 * and keeps the cadet still while it is open).
 */
export function QuickSignup({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [lists, setLists] = useState<string[]>(() => initialLists(readGame()));
  const [honeypot, setHoneypot] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [invalid, setInvalid] = useState<string | null>(null);
  const already = readGame().lists;

  const toggle = (id: string) => setLists((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const problem = validateQuickSignup(email, lists);
    setInvalid(problem);
    if (problem) return;
    setState({ kind: "sending" });
    const result = await signup(email.trim(), lists, honeypot, "quick");
    if (!result.ok) {
      setState({ kind: "error", text: result.error });
      return;
    }
    updateGame((game) => ({
      ...game,
      access: result.access ?? game.access,
      lists: Array.from(new Set([...game.lists, ...result.lists])),
      source: game.source ?? "site",
      signedUp: true,
    }));
    setState({ kind: "done", lines: result.lines.length ? result.lines : ["Check your inbox to confirm."] });
  }

  return (
    <div className="panel-backdrop" onClick={onClose}>
      <section className="panel panel-quick" role="dialog" aria-modal="true" aria-labelledby="quick-title" onClick={(event) => event.stopPropagation()}>
        <header className="panel-head">
          <h2 id="quick-title">{state.kind === "done" ? "Check your inbox" : "Subscribe to the newsletters"}</h2>
          <button type="button" className="panel-close" onClick={onClose}>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        {state.kind === "done" ? (
          <div className="quick-done" role="status">
            {state.lines.map((line) => (
              <p key={line} className="panel-text">
                {line}
              </p>
            ))}
            <p className="panel-fine">Nothing is sent until you click the link in that email.</p>
            <button type="button" className="quick-submit" onClick={onClose} autoFocus>
              Back to the room
            </button>
          </div>
        ) : (
          <form className="quick-form" onSubmit={submit} noValidate>
            <p className="quick-pitch">Subscribe to our free email newsletters: The React Native Rewind (weekly React Native news) and The Agentic Rewind (AI tools, tested). Pick one or both.</p>
            <fieldset className="quick-lists">
              <legend className="sr-only">Newsletters</legend>
              {NEWSLETTER_OPTIONS.map((option) => (
                <label key={option.id} className={`quick-list${lists.includes(option.id) ? " is-on" : ""}`}>
                  <input type="checkbox" checked={lists.includes(option.id)} onChange={() => toggle(option.id)} />
                  <span className="quick-box" aria-hidden="true" />
                  <span>
                    <strong>{option.name}</strong>
                    <span className="quick-line">{already.includes(option.id) ? "You are already on this one." : option.line}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="term-hp" aria-hidden="true">
              <label>
                Leave this empty
                <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(event) => setHoneypot(event.target.value)} name="hp_field" />
              </label>
            </div>
            <label className="quick-email">
              <span>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setInvalid(null);
                  if (state.kind === "error") setState({ kind: "idle" });
                }}
                aria-invalid={invalid ? true : undefined}
                aria-describedby={invalid || state.kind === "error" ? "quick-error" : undefined}
                autoFocus
              />
            </label>
            {(invalid || state.kind === "error") && (
              <p id="quick-error" className="panel-error" role="alert">
                {invalid ?? (state.kind === "error" ? state.text : "")}
              </p>
            )}
            <button type="submit" className="quick-submit" disabled={state.kind === "sending"} aria-busy={state.kind === "sending"}>
              {state.kind === "sending" ? "Sending…" : "Subscribe"}
            </button>
            <p className="panel-fine">Free. We email you a confirmation link first; you are only subscribed once you click it. Unsubscribe any time.</p>
          </form>
        )}
      </section>
    </div>
  );
}
