"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { SoundToggle } from "@/game/SoundToggle";
import { sound } from "@/game/sound";
import {
  GROUP_AGENTS,
  GROUP_BOTTLENECKS,
  GROUP_PLATFORMS,
  GROUP_WANTS,
  MAX_BOTTLENECKS,
} from "@/lib/group/apply";
import { citySuggestions, countrySuggestions, resolveCountry } from "@/lib/group/places";
import { captureEvent, failureReason } from "@/lib/analytics";
import { Typeahead } from "./Typeahead";

const STEPS = ["name", "profession", "based", "project", "stack", "wants", "bottleneck", "commit"] as const;
type Step = (typeof STEPS)[number] | "done";

type Answers = {
  name: string;
  email: string;
  workplace: string;
  role: string;
  city: string;
  country: string;
  workingOn: string;
  primaryPlatforms: string[];
  codingAgents: string[];
  wants: string[];
  wantsNote: string;
  bottlenecks: string[];
  bottleneckNote: string;
  feedback: boolean | null;
};

type FieldErrors = Partial<Record<keyof Answers, string>>;

const EMPTY: Answers = {
  name: "",
  email: "",
  workplace: "",
  role: "",
  city: "",
  country: "",
  workingOn: "",
  primaryPlatforms: [],
  codingAgents: [],
  wants: [],
  wantsNote: "",
  bottlenecks: [],
  bottleneckNote: "",
  feedback: null,
};

const PRIVACY =
  "We use your email and details only to review this application and send the invite if it's a fit. WhatsApp groups show members' phone numbers.";

export function GroupForm() {
  const [step, setStep] = useState<Step>("name");
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [hp, setHp] = useState("");
  const [cities, setCities] = useState<Record<string, string[]>>({});
  const lastViewedStep = useRef<string | null>(null);
  const started = useRef(false);
  const completedViewed = useRef(false);

  const index = step === "done" ? STEPS.length : STEPS.indexOf(step);
  const progress = step === "done" ? 100 : ((index + 1) / STEPS.length) * 100;
  const countryName = resolveCountry(answers.country) ?? answers.country.trim();
  const countryOptions = useMemo(() => countrySuggestions(answers.country), [answers.country]);
  const cityOptions = useMemo(
    () => citySuggestions(countryName, answers.city, cities),
    [answers.city, cities, countryName],
  );

  useEffect(() => {
    if (step !== "based" || Object.keys(cities).length > 0) return;
    void import("@/lib/group/cities.json").then((mod) => {
      setCities(mod.default as Record<string, string[]>);
    });
  }, [cities, step]);

  useEffect(() => {
    if (step === "done") {
      if (completedViewed.current) return;
      completedViewed.current = true;
      captureEvent("join_completed");
      return;
    }
    completedViewed.current = false;
    if (lastViewedStep.current === step) return;
    lastViewedStep.current = step;
    const step_index = STEPS.indexOf(step) + 1;
    captureEvent("join_step_viewed", { step, step_index });
    if (step === "name" && !started.current) {
      started.current = true;
      captureEvent("join_started");
    }
  }, [step]);

  function set<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setFormError(null);
  }

  function problems(): FieldErrors {
    const next: FieldErrors = {};
    if (step === "name") {
      if (!answers.name.trim()) next.name = "Please enter your name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answers.email.trim())) next.email = "Please enter a valid email address.";
    }
    if (step === "profession") {
      if (!answers.workplace.trim()) next.workplace = "Please enter where you work.";
      if (!answers.role.trim()) next.role = "Please enter your title.";
    }
    if (step === "based") {
      if (!answers.city.trim()) next.city = "Please enter your city.";
      if (!resolveCountry(answers.country)) next.country = "Please enter your country.";
    }
    if (step === "project" && answers.workingOn.trim().length < 20) {
      next.workingOn = "Please write a few sentences about what you're working on.";
    }
    if (step === "stack") {
      if (answers.primaryPlatforms.length === 0) next.primaryPlatforms = "Please pick at least one primary platform.";
      if (answers.codingAgents.length === 0) next.codingAgents = "Please pick at least one coding agent.";
    }
    if (step === "wants" && answers.wants.length === 0) next.wants = "Please pick at least one thing you want from the group.";
    if (step === "bottleneck" && answers.bottlenecks.length === 0) next.bottlenecks = "Please pick at least one bottleneck.";
    if (step === "commit" && answers.feedback !== true) {
      next.feedback =
        answers.feedback === false
          ? "Please choose yes if you can make that commitment."
          : "Please pick yes or no.";
    }
    return next;
  }

  function payload() {
    return {
      name: answers.name,
      email: answers.email,
      workplace: answers.workplace,
      role: answers.role,
      city: answers.city,
      country: resolveCountry(answers.country) ?? answers.country,
      workingOn: answers.workingOn,
      primaryPlatforms: answers.primaryPlatforms,
      codingAgents: answers.codingAgents,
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
    if (sending) return;
    sound.unlock();
    const issues = problems();
    setErrors(issues);
    setFormError(null);
    const at = STEPS.indexOf(step as (typeof STEPS)[number]);
    const step_index = at + 1;
    if (Object.keys(issues).length > 0) {
      captureEvent("join_validation_error", { step, step_index });
      return;
    }
    if (step === "based") {
      const country = resolveCountry(answers.country);
      if (country) setAnswers((current) => ({ ...current, country }));
    }
    captureEvent("join_step_completed", { step, step_index });
    if (at < STEPS.length - 1) {
      sound.play("click");
      setStep(STEPS[at + 1]!);
      return;
    }
    sound.play("subscribe");
    setSending(true);
    captureEvent("join_submitted");
    try {
      const response = await fetch("/api/group", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const body = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !body?.ok) {
        captureEvent("join_failed", {
          reason: response.ok ? "invalid_response" : failureReason(response.status),
        });
        setFormError(body?.error ?? "Something went wrong. Try again.");
        setSending(false);
        return;
      }
      setStep("done");
    } catch {
      captureEvent("join_failed", { reason: "network_error" });
      setFormError("Something went wrong. Try again.");
      setSending(false);
    }
  }

  function back() {
    const at = STEPS.indexOf(step as (typeof STEPS)[number]);
    if (at <= 0) return;
    sound.unlock();
    sound.play("close");
    setErrors({});
    setFormError(null);
    setStep(STEPS[at - 1]!);
  }

  function toggle(key: "wants" | "primaryPlatforms" | "codingAgents", id: string) {
    const on = answers[key].includes(id);
    sound.unlock();
    sound.play(on ? "uncheck" : "check");
    set(key, on ? answers[key].filter((item) => item !== id) : [...answers[key], id]);
  }

  function toggleCapped(key: "bottlenecks", id: string, max: number) {
    const current = answers[key];
    const on = current.includes(id);
    sound.unlock();
    if (on) {
      sound.play("uncheck");
      set(key, current.filter((item) => item !== id));
      return;
    }
    if (current.length >= max) return;
    sound.play("check");
    set(key, [...current, id]);
  }

  return (
    <div
      className="lead-shell mx-auto flex min-h-dvh w-full max-w-[440px] flex-col px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(18px+env(safe-area-inset-top))]"
      onPointerDown={() => sound.unlock()}
    >
      <div className="mb-4 flex min-h-11 items-center justify-between gap-3">
        {index > 0 && step !== "done" ? (
          <button type="button" className="lead-quiet min-h-11 px-1 text-[15px]" onClick={back}>
            Back
          </button>
        ) : (
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#9aa3b2]">The Platform Rewind</p>
        )}
        <SoundToggle />
      </div>

      {step !== "done" ? (
        <div className="mb-7 h-[3px] overflow-hidden bg-white/10" aria-hidden="true">
          <span className="block h-full bg-[#c8f542] transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      <form className="lead-stage flex flex-1 flex-col" onSubmit={next} noValidate key={step}>
        {step === "name" && (
          <>
            <h1 className="lead-serif mb-3.5 text-[clamp(34px,9vw,46px)] leading-[1.05] tracking-[-0.02em]">
              You&apos;re expected, Cadet!
            </h1>
            <p className="mb-5 text-[#d5d0c4]">
              Earth developers, the agentic era is already out here. This is an application to join the curated WhatsApp
              community. We read every one.
            </p>
            <div className="grid gap-3.5">
              <Field label="Name" value={answers.name} error={errors.name} onChange={(value) => set("name", value)} autoFocus />
              <Field
                label="Email"
                type="email"
                value={answers.email}
                error={errors.email}
                onChange={(value) => set("email", value)}
              />
            </div>
            <p className="mt-4 text-[13px] leading-snug text-[#9aa3b2]">{PRIVACY}</p>
          </>
        )}

        {step === "profession" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              What is your profession?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">Where you work, and what you do there. Independent is fine.</p>
            <div className="grid gap-3.5">
              <Field
                label="Where do you work?"
                value={answers.workplace}
                error={errors.workplace}
                onChange={(value) => set("workplace", value)}
                autoFocus
                placeholder="Company, or independent"
              />
              <Field
                label="What's your title?"
                value={answers.role}
                error={errors.role}
                onChange={(value) => set("role", value)}
                placeholder="Engineer, founder, designer…"
              />
            </div>
          </>
        )}

        {step === "based" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              Where are you based?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">This helps us give away conference tickets.</p>
            <div className="grid gap-3.5">
              <Typeahead
                label="Country"
                value={answers.country}
                error={errors.country}
                options={countryOptions}
                allowCustom={false}
                autoComplete="country-name"
                placeholder="Start typing a country"
                onChange={(value) => set("country", value)}
              />
              <Typeahead
                label="City"
                value={answers.city}
                error={errors.city}
                options={cityOptions}
                autoComplete="address-level2"
                placeholder="Start typing a city"
                onChange={(value) => set("city", value)}
              />
            </div>
          </>
        )}

        {step === "project" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              What are you working on?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">A few sentences. What it is, where it stands, and what you want to move forward.</p>
            <label className="grid gap-1.5">
              <span className="sr-only">What are you working on?</span>
              <textarea
                className={`lead-area${errors.workingOn ? " is-invalid" : ""}`}
                value={answers.workingOn}
                autoFocus
                rows={5}
                placeholder="I'm building… It's at… I want to…"
                aria-invalid={errors.workingOn ? true : undefined}
                onChange={(event) => set("workingOn", event.target.value)}
              />
              {errors.workingOn ? (
                <p className="lead-error" role="alert">
                  {errors.workingOn}
                </p>
              ) : null}
            </label>
          </>
        )}

        {step === "stack" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              What do you mostly build with?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">Primary platform, then the agents you ship with. Pick any that fit.</p>
            <div className="join-stack">
              <section>
                <div className="join-stack-head">
                  <p className="m-0 text-[13px] text-[#9aa3b2]">Primary platform</p>
                </div>
                <Picks
                  items={GROUP_PLATFORMS}
                  selected={answers.primaryPlatforms}
                  chips
                  invalid={Boolean(errors.primaryPlatforms)}
                  onToggle={(id) => toggle("primaryPlatforms", id)}
                />
                {errors.primaryPlatforms ? (
                  <p className="lead-error mt-2" role="alert">
                    {errors.primaryPlatforms}
                  </p>
                ) : null}
              </section>
              <section>
                <div className="join-stack-head">
                  <p className="m-0 text-[13px] text-[#9aa3b2]">Main coding agent</p>
                </div>
                <Picks
                  items={GROUP_AGENTS}
                  selected={answers.codingAgents}
                  chips
                  invalid={Boolean(errors.codingAgents)}
                  onToggle={(id) => toggle("codingAgents", id)}
                />
                {errors.codingAgents ? (
                  <p className="lead-error mt-2" role="alert">
                    {errors.codingAgents}
                  </p>
                ) : null}
              </section>
            </div>
          </>
        )}

        {step === "wants" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              What do you want from the group?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">Pick any that fit. The box under them is optional.</p>
            <Picks items={GROUP_WANTS} selected={answers.wants} invalid={Boolean(errors.wants)} onToggle={(id) => toggle("wants", id)} />
            {errors.wants ? (
              <p className="lead-error mt-2" role="alert">
                {errors.wants}
              </p>
            ) : null}
            <label className="mt-4 grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">Anything else?</span>
              <textarea
                className="lead-area min-h-[88px]"
                value={answers.wantsNote}
                rows={2}
                placeholder="Optional"
                onChange={(event) => set("wantsNote", event.target.value)}
              />
            </label>
          </>
        )}

        {step === "bottleneck" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              What&apos;s your biggest bottleneck right now?
            </h1>
            <p className="mb-5 text-[#d5d0c4]">Pick up to 3. The note is optional.</p>
            <Picks
              items={GROUP_BOTTLENECKS}
              selected={answers.bottlenecks}
              chips
              invalid={Boolean(errors.bottlenecks)}
              disabled={(id) => !answers.bottlenecks.includes(id) && answers.bottlenecks.length >= MAX_BOTTLENECKS}
              onToggle={(id) => toggleCapped("bottlenecks", id, MAX_BOTTLENECKS)}
            />
            {errors.bottlenecks ? (
              <p className="lead-error mt-2" role="alert">
                {errors.bottlenecks}
              </p>
            ) : null}
            <label className="mt-4 grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">Anything to add?</span>
              <textarea
                className="lead-area min-h-[88px]"
                value={answers.bottleneckNote}
                rows={2}
                placeholder="Optional"
                onChange={(event) => set("bottleneckNote", event.target.value)}
              />
            </label>
          </>
        )}

        {step === "commit" && (
          <>
            <StepLabel index={index} />
            <h1 className="lead-serif mb-3 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
              Let&apos;s make one commitment
            </h1>
            <p className="mb-5 text-[#d5d0c4]">This is you saying it out loud.</p>
            <YesNo
              label="Will you show up, introduce yourself, and give honest feedback to others?"
              value={answers.feedback}
              error={errors.feedback}
              onChange={(value) => {
                sound.unlock();
                sound.play(value ? "check" : "uncheck");
                set("feedback", value);
              }}
            />
            <p className="mt-4 text-[13px] leading-snug text-[#9aa3b2]">{PRIVACY}</p>
          </>
        )}

        {step === "done" && (
          <>
            <h1 className="lead-serif mb-3.5 text-[clamp(34px,9vw,46px)] leading-[1.05] tracking-[-0.02em]">
              Transmission received.
            </h1>
            <p className="mb-6 text-[#d5d0c4]">
              We review applications by hand. If it&apos;s a fit, we&apos;ll send the WhatsApp invite to the email you gave us.
            </p>
            <Link className="lead-cta mt-auto" href="/">
              Exit
            </Link>
          </>
        )}

        {formError ? (
          <p className="lead-form-error" role="alert">
            {formError}
          </p>
        ) : null}

        <label className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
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

        {step !== "done" ? (
          <div className="lead-cta-dock">
            <button type="submit" className="lead-cta" disabled={sending}>
              {step === "commit" ? (sending ? "Sending…" : "Send application") : "Continue"}
            </button>
          </div>
        ) : null}
      </form>
      <Link href="/privacy" className="lead-privacy">
        Privacy
      </Link>
    </div>
  );
}

function StepLabel({ index }: { index: number }) {
  return (
    <p className="mb-2.5 text-[13px] uppercase tracking-[0.08em] text-[#9aa3b2]">
      Step {index + 1} of {STEPS.length}
    </p>
  );
}

function Field({
  label,
  value,
  onChange,
  error,
  type = "text",
  autoFocus,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: string;
  autoFocus?: boolean;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[13px] text-[#9aa3b2]">{label}</span>
      <input
        className={`lead-input${error ? " is-invalid" : ""}`}
        type={type}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p className="lead-error" role="alert">
          {error}
        </p>
      ) : null}
    </label>
  );
}

function Picks({
  items,
  selected,
  chips,
  disabled,
  invalid,
  onToggle,
}: {
  items: readonly { id: string; label: string }[];
  selected: string[];
  chips?: boolean;
  disabled?: (id: string) => boolean;
  invalid?: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className={`${chips ? "lead-chips" : "grid gap-2.5"}${invalid ? " lead-picks is-invalid" : " lead-picks"}`}>
      {items.map((item) => {
        const on = selected.includes(item.id);
        const off = disabled?.(item.id) ?? false;
        return (
          <button
            key={item.id}
            type="button"
            className={`lead-choice${on ? " is-on" : ""}`}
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

function YesNo({
  label,
  value,
  error,
  onChange,
}: {
  label: string;
  value: boolean | null;
  error?: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <fieldset className={`m-0 border-0 p-0${error ? " lead-yesno is-invalid" : ""}`}>
      <legend className="mb-3 text-[16px] text-[#f4f1e8]">{label}</legend>
      <div className="join-yesno">
        <button
          type="button"
          className={`lead-choice text-center${value === true ? " is-on" : ""}`}
          aria-pressed={value === true}
          onClick={() => onChange(true)}
        >
          Yes
        </button>
        <button
          type="button"
          className={`lead-choice text-center${value === false ? " is-on" : ""}`}
          aria-pressed={value === false}
          onClick={() => onChange(false)}
        >
          No
        </button>
      </div>
      {error ? (
        <p className="lead-error mt-2" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
