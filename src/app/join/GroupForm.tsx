"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { SoundToggle } from "@/game/SoundToggle";
import { sound } from "@/game/sound";
import { buildScreenFade, buildVoid, spawnDrifter, type Drifter } from "@/game/sim";
import {
  GROUP_AGENTS,
  GROUP_BOTTLENECKS,
  GROUP_LINKS,
  GROUP_MOBILE_STACK,
  GROUP_PLATFORMS,
  GROUP_WANTS,
  MAX_BOTTLENECKS,
  MAX_CODING_AGENTS,
  MOBILE_STACK_NONE,
  isMobilePlatform,
  normalizeLink,
  type GroupLinkId,
} from "@/lib/group/apply";

const STEPS = ["name", "profession", "project", "stack", "wants", "bottleneck", "commit"] as const;
type Step = (typeof STEPS)[number] | "done";

type Answers = {
  name: string;
  email: string;
  workplace: string;
  role: string;
  city: string;
  country: string;
  workingOn: string;
  linkedin: string;
  x: string;
  github: string;
  project: string;
  primaryPlatform: string | null;
  codingAgents: string[];
  mobileStack: string[];
  wants: string[];
  wantsNote: string;
  bottlenecks: string[];
  bottleneckNote: string;
  feedback: boolean | null;
};

const EMPTY: Answers = {
  name: "",
  email: "",
  workplace: "",
  role: "",
  city: "",
  country: "",
  workingOn: "",
  linkedin: "",
  x: "",
  github: "",
  project: "",
  primaryPlatform: null,
  codingAgents: [],
  mobileStack: [],
  wants: [],
  wantsNote: "",
  bottlenecks: [],
  bottleneckNote: "",
  feedback: null,
};

const PRIVACY =
  "We use your email and details only to review this application and send the invite if it's a fit. WhatsApp groups show members' phone numbers.";

/** The shout from 300, through "Spartans, what is your profession?" Played inside the box. */
const CLIP = "/video/profession.mp4?v=2";

export function GroupForm() {
  const [step, setStep] = useState<Step>("name");
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [hp, setHp] = useState("");
  const [glitch, setGlitch] = useState(false);
  const [clip, setClip] = useState(false);

  const index = step === "done" ? STEPS.length : STEPS.indexOf(step);

  function finishClip() {
    setClip(false);
    setStep("profession");
    setGlitch(true);
    sound.play("glitch");
    window.setTimeout(() => setGlitch(false), 320);
  }

  function set<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function problem(): string | null {
    if (step === "name") {
      if (!answers.name.trim()) return "Enter your name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answers.email.trim())) return "Enter a valid email address.";
    }
    if (step === "profession") {
      if (!answers.workplace.trim()) return "Say where you work.";
      if (!answers.role.trim()) return "Say your title.";
      if (!answers.city.trim()) return "Say which city you're in.";
      if (!answers.country.trim()) return "Say which country you're in.";
    }
    if (step === "project") {
      if (answers.workingOn.trim().length < 20) return "Give it a few sentences.";
      let any = false;
      for (const item of GROUP_LINKS) {
        const normalized = normalizeLink(answers[item.id]);
        if (normalized === null) return `Check the ${item.label} link.`;
        if (normalized) any = true;
      }
      if (!any) return "Add at least one link.";
    }
    if (step === "stack") {
      if (!answers.primaryPlatform) return "Pick a primary platform.";
      if (answers.codingAgents.length === 0) return "Pick at least one coding agent.";
    }
    if (step === "wants" && answers.wants.length === 0) return "Pick at least one.";
    if (step === "bottleneck" && answers.bottlenecks.length === 0) return "Pick at least one.";
    if (step === "commit" && answers.feedback !== true) {
      return answers.feedback === false
        ? "We need a yes on this before we can review the application."
        : "Pick yes or no.";
    }
    return null;
  }

  function flash(then: () => void) {
    setGlitch(true);
    window.setTimeout(() => {
      then();
      window.setTimeout(() => setGlitch(false), 280);
    }, 160);
  }

  function payload() {
    return {
      name: answers.name,
      email: answers.email,
      workplace: answers.workplace,
      role: answers.role,
      city: answers.city,
      country: answers.country,
      workingOn: answers.workingOn,
      links: {
        linkedin: answers.linkedin,
        x: answers.x,
        github: answers.github,
        project: answers.project,
      },
      primaryPlatform: answers.primaryPlatform,
      codingAgents: answers.codingAgents,
      mobileStack: isMobilePlatform(answers.primaryPlatform) ? answers.mobileStack : [],
      wants: answers.wants,
      wantsNote: answers.wantsNote,
      bottlenecks: answers.bottlenecks,
      bottleneckNote: answers.bottleneckNote,
      feedback: answers.feedback,
      hp_field: hp,
    };
  }

  async function next(event?: FormEvent) {
    event?.preventDefault();
    if (clip || glitch || sending) return;
    sound.unlock();
    const issue = problem();
    setError(issue);
    if (issue) {
      sound.play("glitch");
      return;
    }
    const at = STEPS.indexOf(step as (typeof STEPS)[number]);
    if (step === "name") {
      sound.play("glitch");
      setGlitch(true);
      window.setTimeout(() => setClip(true), 220);
      return;
    }
    if (at < STEPS.length - 1) {
      sound.play("click");
      flash(() => setStep(STEPS[at + 1]!));
      return;
    }
    sound.play("subscribe");
    setSending(true);
    try {
      const response = await fetch("/api/group", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const body = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !body?.ok) {
        setError(body?.error ?? "Something went wrong. Try again.");
        setSending(false);
        sound.play("glitch");
        return;
      }
      flash(() => setStep("done"));
    } catch {
      setError("Something went wrong. Try again.");
      setSending(false);
      sound.play("glitch");
    }
  }

  function back() {
    if (clip || glitch) return;
    const at = STEPS.indexOf(step as (typeof STEPS)[number]);
    if (at <= 0) return;
    sound.unlock();
    sound.play("close");
    setError(null);
    flash(() => setStep(STEPS[at - 1]!));
  }

  function typed(key: keyof Answers, value: string) {
    sound.unlock();
    sound.play("type");
    set(key, value);
  }

  function toggle(key: "wants", id: string) {
    const on = answers[key].includes(id);
    sound.play(on ? "uncheck" : "check");
    set(key, on ? answers[key].filter((item) => item !== id) : [...answers[key], id]);
  }

  function toggleCapped(key: "codingAgents" | "bottlenecks", id: string, max: number) {
    const current = answers[key];
    const on = current.includes(id);
    if (on) {
      sound.play("uncheck");
      set(key, current.filter((item) => item !== id));
      return;
    }
    if (current.length >= max) {
      sound.play("glitch");
      return;
    }
    sound.play("check");
    set(key, [...current, id]);
  }

  function pickPlatform(id: string) {
    const next = answers.primaryPlatform === id ? null : id;
    sound.play(next ? "check" : "uncheck");
    setAnswers((current) => ({
      ...current,
      primaryPlatform: next,
      mobileStack: isMobilePlatform(next) ? current.mobileStack : [],
    }));
    setError(null);
  }

  function toggleMobile(id: string) {
    const current = answers.mobileStack;
    const on = current.includes(id);
    sound.play(on ? "uncheck" : "check");
    if (on) {
      set("mobileStack", current.filter((item) => item !== id));
      return;
    }
    if (id === MOBILE_STACK_NONE) {
      set("mobileStack", [MOBILE_STACK_NONE]);
      return;
    }
    set("mobileStack", [...current.filter((item) => item !== MOBILE_STACK_NONE), id]);
  }

  return (
    <main className={`group-screen${glitch ? " is-glitching" : ""}`}>
      <VoidField />
      <form className={`group-box${clip ? " is-clip" : ""}`} onSubmit={next} onPointerDown={() => sound.unlock()} noValidate>
        <header className="group-head">
          <p className="group-dots" aria-label={step === "done" ? "Done" : `Step ${index + 1} of ${STEPS.length}`}>
            {STEPS.map((item, i) => (
              <span key={item} className={i === index ? "is-on" : i < index ? "is-done" : ""} />
            ))}
          </p>
          <SoundToggle />
        </header>

        {step === "name" && (
          <>
            <h1 className="group-title">You&apos;re expected, Cadet!</h1>
            <p className="group-line">
              Earth developers, the agentic era is already out here. This is an application to join the curated WhatsApp
              community. We read every one.
            </p>
            <Field label="Name" value={answers.name} onChange={(value) => typed("name", value)} autoFocus />
            <Field label="Email" type="email" value={answers.email} onChange={(value) => typed("email", value)} />
            <p className="group-privacy">{PRIVACY}</p>
          </>
        )}

        {step === "profession" && !clip && (
          <>
            <h1 className="group-title">What is your profession?</h1>
            <p className="group-line">Where you work, and what you do there. Independent is fine.</p>
            <Field label="Where do you work?" value={answers.workplace} onChange={(value) => typed("workplace", value)} autoFocus placeholder="Company, or independent" />
            <Field label="What's your title?" value={answers.role} onChange={(value) => typed("role", value)} placeholder="Engineer, founder, designer…" />
            <p className="group-line">Where you&apos;re based (helps us point conference tickets your way when the moment arrives).</p>
            <div className="group-pair">
              <Field label="City" value={answers.city} onChange={(value) => typed("city", value)} autoComplete="address-level2" />
              <Field label="Country" value={answers.country} onChange={(value) => typed("country", value)} autoComplete="country-name" />
            </div>
          </>
        )}

        {step === "project" && (
          <>
            <h1 className="group-title">What are you working on?</h1>
            <p className="group-line">A few sentences. What it is, where it stands, and what you want to move forward.</p>
            <textarea
              className="group-area group-area-project"
              value={answers.workingOn}
              autoFocus
              rows={5}
              placeholder="I'm building… It's at… I want to…"
              onChange={(event) => typed("workingOn", event.target.value)}
            />
            <p className="group-line group-line-follow">Where we can find you. At least one link. The more the merrier.</p>
            <div className="group-links">
              {GROUP_LINKS.map((item) => (
                <Field
                  key={item.id}
                  label={item.label}
                  value={answers[item.id]}
                  onChange={(value) => typed(item.id as GroupLinkId, value)}
                  placeholder={item.placeholder}
                />
              ))}
            </div>
          </>
        )}

        {step === "stack" && (
          <>
            <h1 className="group-title">What do you mostly build with?</h1>
            <p className="group-line">Primary platform, then the agents you ship with.</p>
            <div className="group-stack">
              <section className="group-stack-section">
                <p className="group-stack-label">Primary platform</p>
                <Picks
                  items={GROUP_PLATFORMS}
                  selected={answers.primaryPlatform ? [answers.primaryPlatform] : []}
                  chips
                  onToggle={pickPlatform}
                />
              </section>
              <section className="group-stack-section">
                <div className="group-stack-head">
                  <p className="group-stack-label">Main coding agent</p>
                  <p className="group-hint">Pick up to 2</p>
                </div>
                <Picks
                  items={GROUP_AGENTS}
                  selected={answers.codingAgents}
                  chips
                  disabled={(id) => !answers.codingAgents.includes(id) && answers.codingAgents.length >= MAX_CODING_AGENTS}
                  onToggle={(id) => toggleCapped("codingAgents", id, MAX_CODING_AGENTS)}
                />
              </section>
              {isMobilePlatform(answers.primaryPlatform) && (
                <section className="group-stack-section">
                  <p className="group-stack-label">Mobile stack you ship with</p>
                  <Picks items={GROUP_MOBILE_STACK} selected={answers.mobileStack} chips onToggle={toggleMobile} />
                </section>
              )}
            </div>
          </>
        )}

        {step === "wants" && (
          <>
            <h1 className="group-title">What do you want from the group?</h1>
            <p className="group-line">Pick any that fit. The box under them is optional.</p>
            <Picks items={GROUP_WANTS} selected={answers.wants} grid onToggle={(id) => toggle("wants", id)} />
            <label className="group-field">
              <span>Anything else?</span>
              <textarea
                className="group-area group-area-short"
                value={answers.wantsNote}
                rows={2}
                placeholder="Optional"
                onChange={(event) => typed("wantsNote", event.target.value)}
              />
            </label>
          </>
        )}

        {step === "bottleneck" && (
          <>
            <h1 className="group-title">What&apos;s your biggest bottleneck right now?</h1>
            <p className="group-line">Pick up to 3. The note is optional.</p>
            <Picks
              items={GROUP_BOTTLENECKS}
              selected={answers.bottlenecks}
              chips
              disabled={(id) => !answers.bottlenecks.includes(id) && answers.bottlenecks.length >= MAX_BOTTLENECKS}
              onToggle={(id) => toggleCapped("bottlenecks", id, MAX_BOTTLENECKS)}
            />
            <label className="group-field">
              <span>Anything to add?</span>
              <textarea
                className="group-area group-area-short"
                value={answers.bottleneckNote}
                rows={2}
                placeholder="Optional"
                onChange={(event) => typed("bottleneckNote", event.target.value)}
              />
            </label>
          </>
        )}

        {step === "commit" && (
          <>
            <h1 className="group-title">One commitment</h1>
            <p className="group-line">This is you saying it out loud.</p>
            <YesNo
              label="Will you show up, introduce yourself, and give honest feedback to others?"
              value={answers.feedback}
              onChange={(value) => {
                sound.play(value ? "check" : "uncheck");
                set("feedback", value);
              }}
            />
            <p className="group-privacy">{PRIVACY}</p>
          </>
        )}

        {step === "done" && <Done />}

        {error && (
          <p className="group-error" role="alert">
            {error}
          </p>
        )}

        <label className="term-hp" aria-hidden="true">
          Company website
          <input
            name="hp_field"
            value={hp}
            onChange={(event) => setHp(event.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />
        </label>

        {step !== "done" && !clip && (
          <div className="group-actions">
            {index > 0 && (
              <button type="button" className="group-back" onClick={back}>
                Back
              </button>
            )}
            <button type="submit" className="term-send" disabled={sending}>
              {step === "commit" ? (sending ? "Sending…" : "Send") : "Continue"}
            </button>
          </div>
        )}

        {clip && <Clip onDone={finishClip} />}
      </form>
    </main>
  );
}

function Clip({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const muted = useSyncExternalStore(
    (listener) => sound.subscribe(listener),
    () => sound.muted,
    () => true,
  );

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = muted;
    if (!muted) void video.play().catch(() => undefined);
  }, [muted]);

  return (
    <div className="group-clip">
      <video ref={ref} src={CLIP} autoPlay playsInline muted={muted} onEnded={onDone} />
      <SoundToggle className="group-clip-sound" />
      <div className="group-actions group-clip-actions">
        <button type="button" className="term-send" onClick={onDone}>
          Skip
        </button>
      </div>
    </div>
  );
}

function Done() {
  return (
    <>
      <h1 className="group-title">Transmission received.</h1>
      <p className="group-line">
        We review applications by hand. If it&apos;s a fit, we&apos;ll send the WhatsApp invite to the email you gave us.
      </p>
      <div className="group-actions">
        <Link className="term-send" href="/">
          Exit
        </Link>
      </div>
    </>
  );
}

/** The same wireframe void, drifting pixels and edge dither as the room. */
function VoidField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = 3;
    let mapW = 1;
    let mapH = 1;
    let origin = { x: 0, y: 0 };
    let drifters: Drifter[] = [];
    let frame = 0;

    const layout = () => {
      mapW = Math.max(32, Math.round(window.innerWidth / scale * 0.8));
      mapH = Math.max(32, Math.round(window.innerHeight / scale * 0.8));
      const built = buildVoid(mapW, mapH);
      origin = built.origin;
      canvas.width = built.canvas.width;
      canvas.height = built.canvas.height;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(built.canvas, 0, 0);
      const plate = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const now = performance.now() / 1000;
      drifters = Array.from({ length: 16 }, () => spawnDrifter(mapW, mapH, now - Math.random() * 4));
      const fade = buildScreenFade(canvas.width, canvas.height, 2);
      const loop = (ms: number) => {
        frame = requestAnimationFrame(loop);
        ctx.putImageData(plate, 0, 0);
        const sec = ms / 1000;
        drifters = drifters.filter((d) => sec - d.born < d.life);
        while (drifters.length < 16) drifters.push(spawnDrifter(mapW, mapH, sec));
        for (const d of drifters) {
          const age = (sec - d.born) / d.life;
          const alpha = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
          if (alpha <= 0) continue;
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.fillStyle = d.color;
          ctx.fillRect(origin.x + d.x + d.vx * (sec - d.born), origin.y + d.y + d.vy * (sec - d.born), d.w, d.h);
        }
        ctx.globalAlpha = 1;
        ctx.drawImage(fade, 0, 0);
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    };

    layout();
    window.addEventListener("resize", layout);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", layout);
    };
  }, []);

  return <canvas ref={ref} className="group-void" aria-hidden="true" />;
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  autoFocus,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoFocus?: boolean;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="term-input group-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Picks({
  items,
  selected,
  chips,
  grid,
  disabled,
  onToggle,
}: {
  items: readonly { id: string; label: string }[];
  selected: string[];
  chips?: boolean;
  grid?: boolean;
  disabled?: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className={`group-picks${chips ? " is-chips" : ""}${grid ? " is-grid" : ""}`}>
      {items.map((item) => {
        const on = selected.includes(item.id);
        const off = disabled?.(item.id) ?? false;
        return (
          <button
            key={item.id}
            type="button"
            className={on ? "is-on" : ""}
            aria-pressed={on}
            disabled={off}
            onClick={() => onToggle(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  return (
    <fieldset className="group-yesno">
      <legend>{label}</legend>
      <div>
        <button type="button" className={value === true ? "is-on" : ""} aria-pressed={value === true} onClick={() => onChange(true)}>
          Yes
        </button>
        <button type="button" className={value === false ? "is-on" : ""} aria-pressed={value === false} onClick={() => onChange(false)}>
          No
        </button>
      </div>
    </fieldset>
  );
}
