"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { signup, talk } from "@/game/api";
import { Goodbye } from "@/game/Goodbye";
import { sound } from "@/game/sound";
import { SoundToggle } from "@/game/SoundToggle";
import { GlyphRain } from "@/game/GlyphRain";
import { ReaderCount, Supporters } from "@/game/Supporters";
import { NEWSLETTER_OPTIONS } from "@/game/quickSignup";
import { GLITCH_MS, GREEN_HOLD_MS, shownSegments, type Entrance } from "@/game/termHighlight";
import { addShard, readGame, updateGame, type ChatLine } from "@/game/store";
import { WELCOME, WELCOME_BACK, WELCOME_LINKED } from "@/lib/mothership/welcome";
import { ALL, BOX, boxClass, FORM_CHARS_PER_TICK, FORM_TICK_MS, revealPlan, Typed } from "@/game/reveal";
import { SUPPORTERS } from "@/data/supporters";

/** Put the caret in the email field on desktop; on touch screens don't pop the keyboard on its own. */
function focusIfFinePointer(input: HTMLInputElement | null) {
  if (input && window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
}

const HEADLINE = "Subscribe to our free email newsletters";
const PICK = "Pick your newsletters. Tick one or both:";
const EMAIL_LABEL = "Your email>";
const SUBSCRIBE = "Subscribe";
const FINE = "Free. Each newsletter sends you a confirmation email first; you are only subscribed once you click its link. Unsubscribe any time.";
const SUPPORTERS_TITLE = "Earthling supporters";

type Kind = "system" | "ship" | "cadet" | "status" | "error";
type Entry = { id: number; kind: Kind; text: string; shown: number; live?: boolean };

const LISTS = NEWSLETTER_OPTIONS;

/** The order the form types in, after the greeting. */
export const FORM_REVEAL = revealPlan([
  { key: "headline", length: HEADLINE.length },
  { key: "pick", length: PICK.length },
  ...LISTS.flatMap((list) => [
    { key: `tick-${list.id}`, length: BOX },
    { key: `name-${list.id}`, length: list.name.length },
    { key: `line-${list.id}`, length: list.line.length },
  ]),
  { key: "email", length: EMAIL_LABEL.length },
  { key: "field", length: BOX },
  { key: "subscribe", length: SUBSCRIBE.length },
  { key: "fine", length: FINE.length },
  { key: "supporters", length: SUPPORTERS_TITLE.length },
  ...SUPPORTERS.map((supporter) => ({ key: `logo-${supporter.id}`, length: BOX })),
]);

const CHARS_PER_TICK = 2;
let nextId = 1;

function entry(kind: Kind, text: string, instant: boolean, live = false): Entry {
  return { id: nextId++, kind, text, shown: instant ? text.length : 0, live };
}

export function Terminal({
  linked,
  still,
  note,
  onLeave,
  onShard,
}: {
  linked: boolean;
  still: boolean;
  note: string | null;
  onLeave: () => void;
  onShard: (shard: number) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>(() => {
    const opening: Entry[] = [];
    if (note) opening.push(entry("status", note, still));
    if (linked) {
      const history = readGame().chat.slice(-6);
      const lines = history.length > 0 ? WELCOME_BACK : WELCOME_LINKED;
      opening.push(...lines.map((line, i) => entry(i === 0 ? "system" : "ship", line, still)));
      for (const line of history) opening.push(entry(line.role === "user" ? "cadet" : "ship", line.content, true));
    } else {
      opening.push(...WELCOME.map((line, i) => entry(i === 0 ? "system" : "ship", line, still)));
    }
    return opening;
  });
  const [stage, setStage] = useState<"signup" | "sending" | "chat" | "bye">(linked ? "chat" : "signup");
  const [lists, setLists] = useState<string[]>(["react-native", "agentic"]);
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  // The new-shard toast waits for the room, so it does not sit on top of the goodbye.
  const shardPending = useRef(false);
  const leave = useCallback(() => {
    if (shardPending.current) {
      shardPending.current = false;
      onShard(1);
    }
    onLeave();
  }, [onLeave, onShard]);

  const typing = entries.some((item) => item.shown < item.text.length && !item.live);
  // After the greeting, the form types itself in (a first visit only). ALL = all of it, at once.
  const [formShown, setFormShown] = useState(() => (linked || still ? ALL : 0));
  const revealing = stage === "signup" && formShown < FORM_REVEAL.total;
  const emailRef = useRef<HTMLInputElement>(null);
  // While it subscribes and says goodbye, the form stays on screen (the goodbye takes it apart letter by letter).
  // A first-visit entrance: the welcome types out all green, glitches for under a second, then settles
  // to gray with only the key words left bright. Linked readers (and reduced motion) skip it.
  const [entrance, setEntrance] = useState<Entrance>(linked || still ? "settled" : "green");
  const fancy = !linked;
  useEffect(() => {
    if (entrance === "settled" || typing || revealing) return;
    const timer = window.setTimeout(() => {
      if (entrance === "green") sound.play("glitch");
      setEntrance(entrance === "green" ? "glitch" : "settled");
    }, entrance === "green" ? GREEN_HOLD_MS : GLITCH_MS);
    return () => window.clearTimeout(timer);
  }, [entrance, typing, revealing]);

  // Type the newest lines out, one after another.
  useEffect(() => {
    if (!typing) return;
    const timer = window.setInterval(() => {
      setEntries((current) => {
        const index = current.findIndex((item) => item.shown < item.text.length && !item.live);
        if (index < 0) return current;
        const next = current.slice();
        const item = next[index];
        if (item) next[index] = { ...item, shown: Math.min(item.text.length, item.shown + CHARS_PER_TICK) };
        sound.play("type", { pitch: 0.9 + Math.random() * 0.2 });
        return next;
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [typing]);

  // Then the form, at the same quick pace, all the way to the end.
  useEffect(() => {
    if (typing || !revealing) return;
    const timer = window.setInterval(() => {
      setFormShown((shown) => Math.min(FORM_REVEAL.total, shown + FORM_CHARS_PER_TICK));
      sound.play("type", { pitch: 0.9 + Math.random() * 0.2 });
    }, FORM_TICK_MS);
    return () => window.clearInterval(timer);
  }, [typing, revealing]);

  // The caret goes into the email field once it is there.
  useEffect(() => {
    if (stage === "signup" && !typing && !revealing) focusIfFinePointer(emailRef.current);
  }, [stage, typing, revealing]);

  // Keep the newest line in view while it types; once it has all typed, show it from the top.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = typing || stage === "chat" ? log.scrollHeight : 0;
  }, [entries, typing, stage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        leave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      abortRef.current?.abort();
    };
  }, [leave]);

  // A deliberate skip (a click on the text): everything typed at once.
  const finishTyping = () => {
    setEntries((current) => current.map((item) => ({ ...item, shown: item.text.length })));
    setFormShown(ALL);
  };

  const push = (...items: Entry[]) => setEntries((current) => [...current, ...items]);

  async function onSignup(event: FormEvent) {
    event.preventDefault();
    if (stage !== "signup") return;
    if (lists.length === 0) {
      push(entry("error", "Pick at least one newsletter to subscribe to.", true));
      return;
    }
    sound.play("subscribe");
    setStage("sending");
    push(entry("system", `SUBSCRIBING . . . ${lists.length === 2 ? "2 NEWSLETTERS" : "1 NEWSLETTER"}`, still));
    const result = await signup(email, lists, honeypot, "terminal");
    if (!result.ok) {
      push(entry("error", result.error, still));
      setStage("signup");
      return;
    }
    updateGame((state) => ({
      ...state,
      access: result.access ?? state.access,
      lists: Array.from(new Set([...state.lists, ...result.lists])),
      source: state.source ?? "site",
      signedUp: true,
    }));
    addShard(1);
    shardPending.current = true;
    // Nothing more loads here: the screen says goodbye, then the player is in the room.
    setStage("bye");
  }

  async function onSend(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim().slice(0, 400);
    const access = readGame().access;
    if (!text || busy) return;
    setDraft("");
    setBusy(true);
    const history: ChatLine[] = [...readGame().chat, { role: "user", content: text }];
    const reply = entry("ship", "", true, true);
    push(entry("cadet", text, true), reply);
    const controller = new AbortController();
    abortRef.current = controller;
    const result = await talk(
      access,
      history,
      (sofar) => setEntries((current) => current.map((item) => (item.id === reply.id ? { ...item, text: sofar, shown: sofar.length } : item))),
      controller.signal,
    );
    setBusy(false);
    if (!result.ok) {
      setEntries((current) => current.map((item) => (item.id === reply.id ? { ...item, kind: "error", text: result.error || "Transmission cut.", shown: 999, live: false } : item)));
      return;
    }
    setEntries((current) => current.map((item) => (item.id === reply.id ? { ...item, live: false } : item)));
    updateGame((state) => ({ ...state, chat: [...history, { role: "assistant" as const, content: result.text }].slice(-24) }));
  }

  const toggle = (id: string) => {
    sound.play(lists.includes(id) ? "uncheck" : "check");
    setLists((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const at = FORM_REVEAL.at;
  return (
    <div className={`term${stage === "bye" ? (still ? " is-leaving-still" : " is-leaving") : ""}`} role="dialog" aria-modal="true" aria-label="Mothership terminal">
      <GlyphRain side="left" still={still} />
      <GlyphRain side="right" still={still} />
      <div className={`term-crt${still ? "" : " term-flicker"}${stage === "chat" ? " is-chat" : ""}${fancy && stage !== "chat" ? ` is-entrance is-${entrance}` : ""}${stage === "bye" ? (still ? " is-bye-still" : " is-bye") : ""}`}>
        <header className="term-head">
          <div className="term-id">
            <p className="term-title">Mothership · the Archivist</p>
            <ReaderCount />
          </div>
          <SoundToggle className="term-sound" />
          <button type="button" className="term-leave" onClick={leave}>
            {stage === "chat" ? "Leave screen" : "Look around first"} <kbd>Esc</kbd>
          </button>
        </header>

        <div className="term-log" ref={logRef} aria-live="polite" onClick={finishTyping}>
          {entries.map((item) => (
            <p key={item.id} className={`term-line term-${item.kind}`}>
              {item.kind === "cadet" ? <span className="term-who">Cadet&gt; </span> : null}
              {item.kind === "ship" ? <span className="term-who">Mothership&gt; </span> : null}
              {shownSegments(item.text, item.shown).map((segment, i) =>
                segment.key ? (
                  <strong key={i} className="term-key">
                    {segment.text}
                  </strong>
                ) : (
                  <span key={i}>{segment.text}</span>
                ),
              )}
              {(item.live || item.shown < item.text.length) && <span className="term-caret" aria-hidden="true" />}
            </p>
          ))}
        </div>

        {stage !== "chat" && (
          <form className={`term-form${revealing ? " is-revealing" : ""}`} onSubmit={onSignup} onClick={revealing ? finishTyping : undefined}>
            <fieldset className="term-lists">
              <legend>
                <strong className="term-key term-headline">
                  <Typed text={HEADLINE} at={at.headline ?? 0} shown={formShown} />
                </strong>
                <span className="term-pick">
                  <Typed text={PICK} at={at.pick ?? 0} shown={formShown} />
                </span>
              </legend>
              {LISTS.map((list) => {
                const on = lists.includes(list.id);
                return (
                  <label key={list.id} className={`term-check${on ? " is-on" : ""}`}>
                    <input type="checkbox" className={`term-tick${boxClass(at[`tick-${list.id}`] ?? 0, formShown)}`} checked={on} onChange={() => toggle(list.id)} />
                    <span className="term-option">
                      <strong className="term-key">
                        <Typed text={list.name} at={at[`name-${list.id}`] ?? 0} shown={formShown} />
                      </strong>
                      <span className="term-sub">
                        <Typed text={list.line} at={at[`line-${list.id}`] ?? 0} shown={formShown} />
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <div className="term-hp" aria-hidden="true">
              <label>
                Leave this empty
                <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(event) => setHoneypot(event.target.value)} name="hp_field" />
              </label>
            </div>
            <label className="term-input term-email">
              <span>
                <Typed text={EMAIL_LABEL} at={at.email ?? 0} shown={formShown} />
              </span>
              <input
                type="email"
                required
                ref={emailRef}
                className={boxClass(at.field ?? 0, formShown).trim() || undefined}
                autoComplete="email"
                inputMode="email"
                placeholder="your@email.com"
                value={email}
                onChange={(event) => {
                  sound.play("key", { pitch: 0.85 + Math.random() * 0.3 });
                  setEmail(event.target.value);
                }}
                disabled={stage === "sending" || stage === "bye"}
              />
            </label>
            <button
              className={`term-send term-subscribe${boxClass(at.subscribe ?? 0, formShown)}`}
              type="submit"
              disabled={stage === "sending" || stage === "bye"}
              aria-busy={stage === "sending"}
            >
              {stage === "sending" ? "Subscribing…" : <Typed text={SUBSCRIBE} at={at.subscribe ?? 0} shown={formShown} />}
            </button>
            <p className="term-fine">
              <Typed text={FINE} at={at.fine ?? 0} shown={formShown} />
            </p>
          </form>
        )}

        {stage !== "chat" && <Supporters shown={formShown} at={at} />}


        {stage === "chat" && !typing && (
          <form className="term-form term-chat" onSubmit={onSend}>
            <label className="term-input">
              <span>Cadet&gt;</span>
              <input
                autoFocus
                maxLength={400}
                placeholder={busy ? "Receiving . . ." : "Ask the Mothership"}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label="Message to the Mothership"
              />
            </label>
            <button className="term-send" type="submit" disabled={busy || !draft.trim()}>
              Send
            </button>
            <p className="term-fine">The Mothership is an AI character. Keep personal details out of the chat.</p>
          </form>
        )}
      </div>
      {stage === "bye" && <Goodbye still={still} email={email} onDone={leave} />}
    </div>
  );
}
