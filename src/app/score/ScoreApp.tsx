"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { SoundToggle } from "@/game/SoundToggle";
import { sound } from "@/game/sound";
import { captureEvent, failureReason } from "@/lib/analytics";
import {
  QUESTIONS,
  TURNOVER_OPTIONS,
  TURNOVER_PROMPT,
  type QuestionId,
  type ScoreAnswers,
  type TurnoverId,
} from "@/lib/score/questions";
import type { ScoreResult } from "@/lib/score/result";
import { composePhone, DEFAULT_DIAL_ISO } from "@/lib/score/dialCodes";
import { PhoneField } from "./PhoneField";

type CaptureErrors = {
  firstName?: string;
  email?: string;
  phone?: string;
  q1Other?: string;
};

type Step = "landing" | QuestionId | "turnover" | "capture" | "result";
type DraftAnswers = Partial<ScoreAnswers>;
type UtmParams = {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
};

const QUESTION_IDS: QuestionId[] = ["q1", "q2", "q3", "q4", "q5", "q6"];
const SCORE_FUNNEL_STEPS = ["q1", "q2", "q3", "q4", "q5", "q6", "turnover", "capture"] as const;
type ScoreFunnelStep = (typeof SCORE_FUNNEL_STEPS)[number];

function isScoreFunnelStep(step: Step): step is ScoreFunnelStep {
  return (SCORE_FUNNEL_STEPS as readonly string[]).includes(step);
}

function scoreStepIndex(step: ScoreFunnelStep): number {
  return SCORE_FUNNEL_STEPS.indexOf(step) + 1;
}

const NEWSLETTER_LOGOS = [
  { src: "/score/the-react-native-rewind.png", alt: "The React Native Rewind", width: 640, height: 349 },
  { src: "/score/the-agentic-rewind.png", alt: "The Agentic Rewind", width: 640, height: 256 },
] as const;

const SPONSOR_LOGOS = [
  { src: "/score/sponsors/codemagic.png", alt: "Codemagic", width: 460, height: 85 },
  { src: "/score/sponsors/revenuecat.png", alt: "RevenueCat", width: 416, height: 120 },
  { src: "/score/sponsors/amazon-developer.png", alt: "Amazon Developer", width: 250, height: 100 },
  { src: "/score/sponsors/maestro.png", alt: "Maestro", width: 628, height: 155 },
  { src: "/score/sponsors/bitrise.png", alt: "Bitrise", width: 689, height: 255 },
  { src: "/score/sponsors/reactvision.png", alt: "React Vision", width: 541, height: 319 },
  { src: "/score/sponsors/ai-coding-summit.png", alt: "AI Coding Summit", width: 564, height: 143 },
  { src: "/score/sponsors/agent-conf.png", alt: "Agent Conf", width: 800, height: 344 },
] as const;
function readUtms(): UtmParams {
  if (typeof window === "undefined") {
    return { utm_source: "", utm_medium: "", utm_campaign: "", utm_content: "" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    utm_source: params.get("utm_source")?.trim() ?? "",
    utm_medium: params.get("utm_medium")?.trim() ?? "",
    utm_campaign: params.get("utm_campaign")?.trim() ?? "",
    utm_content: params.get("utm_content")?.trim() ?? "",
  };
}

function isComplete(answers: DraftAnswers): answers is ScoreAnswers {
  if (!answers.q1 || !answers.q2 || !answers.q3 || !answers.q4 || !answers.q5 || !answers.q6 || !answers.turnover) {
    return false;
  }
  if (answers.q1 === "other" && !answers.q1Other?.trim()) return false;
  return true;
}

export function ScoreApp() {
  const [step, setStep] = useState<Step>("landing");
  const [answers, setAnswers] = useState<DraftAnswers>({});
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneIso, setPhoneIso] = useState(DEFAULT_DIAL_ISO);
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [hpField, setHpField] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<CaptureErrors>({});
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [saved, setSaved] = useState(true);
  const advancing = useRef(false);
  const lastViewedStep = useRef<string | null>(null);
  const lastResultKey = useRef<string | null>(null);
  const utm = useMemo(() => readUtms(), []);

  useEffect(() => {
    if (!isScoreFunnelStep(step)) {
      lastViewedStep.current = step;
      return;
    }
    if (lastViewedStep.current === step) return;
    lastViewedStep.current = step;
    captureEvent("score_step_viewed", { step, step_index: scoreStepIndex(step) });
  }, [step]);

  useEffect(() => {
    if (step !== "result" || !result) {
      lastResultKey.current = null;
      return;
    }
    const key = `${result.score}:${result.band.id}`;
    if (lastResultKey.current === key) return;
    lastResultKey.current = key;
    captureEvent("score_result_viewed", { score: result.score, tier: result.band.id });
  }, [result, step]);

  const questionIndex = QUESTION_IDS.indexOf(step as QuestionId);
  const question = questionIndex >= 0 ? QUESTIONS[questionIndex] : null;
  const progress =
    step === "landing" ? 0 : step === "turnover" || step === "capture" || step === "result" ? 100 : ((questionIndex + 1) / 7) * 100;

  function goBack() {
    sound.unlock();
    sound.play("close");
    setError("");
    setFieldErrors({});
    if (step === "q1") setStep("landing");
    else if (step === "capture") setStep("turnover");
    else if (step === "turnover") setStep("q6");
    else if (questionIndex > 0) setStep(QUESTION_IDS[questionIndex - 1]);
  }

  function choose(id: QuestionId, value: string | number) {
    if (advancing.current) return;
    sound.unlock();
    setError("");
    if (id === "q1" && value === "other") {
      sound.play("check");
      setAnswers((current) => ({ ...current, q1: "other" }));
      return;
    }
    advancing.current = true;
    sound.play("check");
    setAnswers((current) => ({
      ...current,
      [id]: value,
      ...(id === "q1" ? { q1Other: "" } : {}),
    }));
    captureEvent("score_step_completed", {
      step: id,
      step_index: scoreStepIndex(id),
      answer: value,
    });
    window.setTimeout(() => {
      const nextIndex = QUESTION_IDS.indexOf(id) + 1;
      setStep(nextIndex >= QUESTION_IDS.length ? "turnover" : QUESTION_IDS[nextIndex]);
      advancing.current = false;
    }, 160);
  }

  function chooseTurnover(value: TurnoverId) {
    if (advancing.current) return;
    sound.unlock();
    setError("");
    advancing.current = true;
    sound.play("check");
    setAnswers((current) => ({ ...current, turnover: value }));
    captureEvent("score_step_completed", {
      step: "turnover",
      step_index: scoreStepIndex("turnover"),
      answer: value,
    });
    window.setTimeout(() => {
      setStep("capture");
      advancing.current = false;
    }, 160);
  }

  function continueOther() {
    const text = answers.q1Other?.trim() ?? "";
    if (!text) {
      setFieldErrors({ q1Other: "Please enter what kind of business you run." });
      return;
    }
    sound.unlock();
    sound.play("click");
    setError("");
    setFieldErrors({});
    setAnswers((current) => ({ ...current, q1: "other", q1Other: text }));
    captureEvent("score_step_completed", {
      step: "q1",
      step_index: scoreStepIndex("q1"),
      answer: "other",
    });
    setStep("q2");
  }

  function captureProblems(): CaptureErrors {
    const next: CaptureErrors = {};
    if (!firstName.trim()) next.firstName = "Please enter your first name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Please enter a valid email address.";
    const composed = composePhone(phoneIso, phone);
    const digits = composed.replace(/\D/g, "");
    if (!composed || digits.length < 7 || digits.length > 15) next.phone = "Please enter a valid phone number.";
    return next;
  }

  async function reveal(event?: FormEvent) {
    event?.preventDefault();
    if (!isComplete(answers)) {
      setError(answers.turnover ? "Please answer all 6 questions." : "Please pick your yearly turnover.");
      return;
    }
    const issues = captureProblems();
    setFieldErrors(issues);
    if (Object.keys(issues).length > 0) return;

    sound.unlock();
    setPending(true);
    setError("");
    captureEvent("score_submitted");
    try {
      const response = await fetch("/api/score", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          firstName,
          email,
          phone: composePhone(phoneIso, phone),
          website,
          instagram,
          answers,
          utm,
          hp_field: hpField,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string; result?: ScoreResult; saved?: boolean };
      if (!response.ok || !data.ok || !data.result) {
        captureEvent("score_submit_failed", {
          reason: response.ok ? "invalid_response" : failureReason(response.status),
        });
        setError(data.error || "Something went wrong. Try again.");
        return;
      }
      setResult(data.result);
      setSaved(data.saved !== false);
      sound.play("subscribe");
      setStep("result");
    } catch {
      captureEvent("score_submit_failed", { reason: "network_error" });
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  function retake() {
    setAnswers({});
    setFirstName("");
    setEmail("");
    setPhone("");
    setPhoneIso(DEFAULT_DIAL_ISO);
    setWebsite("");
    setInstagram("");
    setHpField("");
    setError("");
    setFieldErrors({});
    setResult(null);
    setSaved(true);
    setStep("landing");
  }

  const showChrome = step !== "landing" && step !== "result";

  return (
    <div
      className="lead-shell mx-auto flex min-h-dvh w-full max-w-[440px] flex-col px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(18px+env(safe-area-inset-top))]"
      onPointerDown={() => sound.unlock()}
    >
      {showChrome ? (
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3">
          <button type="button" className="lead-quiet min-h-11 px-1 text-[15px]" onClick={goBack}>
            Back
          </button>
          <div className="flex items-center gap-3">
            <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#9aa3b2]">The Platform Rewind</p>
            <SoundToggle />
          </div>
        </div>
      ) : (
        <div className="mb-4 flex min-h-11 items-center justify-end">
          <SoundToggle />
        </div>
      )}

      {showChrome ? (
        <div className="mb-7 h-[3px] overflow-hidden bg-white/10" aria-hidden="true">
          <span className="block h-full bg-[#c8f542] transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      {step === "landing" ? (
        <section className="lead-stage flex flex-1 flex-col" key="landing">
          <p className="mb-3.5 text-xs uppercase tracking-[0.18em] text-[#c8f542]">The Platform Rewind</p>
          <h1 className="lead-serif mb-3.5 text-[clamp(34px,9vw,46px)] leading-[1.05] tracking-[-0.02em]">
            How ready is your business for AI?
          </h1>
          <p className="mb-4 text-[#d5d0c4]">
            6 questions. 90 seconds. Get your AI Readiness Score out of 100 and see the fastest custom AI system or
            workflow you can put to work in your business right now.
          </p>
          <p className="mb-5 text-[15px] text-[#9aa3b2]">
            There is no passing grade — most businesses land in the middle. Answer with what&apos;s true today, not what
            you wish were true.
          </p>
          <div className="score-proof mb-6">
            <div className="score-proof-newsletters">
              {NEWSLETTER_LOGOS.map((logo) => (
                <Image
                  key={logo.src}
                  src={logo.src}
                  alt={logo.alt}
                  width={logo.width}
                  height={logo.height}
                  loading="eager"
                  className="score-proof-newsletter"
                />
              ))}
            </div>
            <p className="score-proof-label">Sponsors and partners</p>
            <ul className="score-proof-sponsors">
              {SPONSOR_LOGOS.map((logo) => (
                <li key={logo.src}>
                  <Image
                    src={logo.src}
                    alt={logo.alt}
                    width={logo.width}
                    height={logo.height}
                    className="score-proof-sponsor"
                  />
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className="lead-cta mt-auto"
            onClick={() => {
              sound.unlock();
              sound.play("click");
              captureEvent("score_started");
              setStep("q1");
            }}
          >
            Get my score (90 sec)
          </button>
        </section>
      ) : null}

      {question ? (
        <section className="lead-stage flex flex-1 flex-col" key={question.id}>
          <p className="mb-2.5 text-[13px] uppercase tracking-[0.08em] text-[#9aa3b2]">
            Question {questionIndex + 1} of 6
          </p>
          <h1 className="lead-serif mb-5 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
            {question.prompt}
          </h1>
          <div className="grid gap-2.5">
            {question.options.map((option) => {
              const selected = answers[question.id] === option.id;
              return (
                <button
                  key={String(option.id)}
                  type="button"
                  className={`lead-choice${selected ? " is-on" : ""}`}
                  onClick={() => choose(question.id, option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {question.id === "q1" && answers.q1 === "other" ? (
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-[13px] text-[#9aa3b2]">What kind of business?</span>
                <input
                  name="q1Other"
                  className={`lead-input${fieldErrors.q1Other ? " is-invalid" : ""}`}
                  value={answers.q1Other ?? ""}
                  onChange={(event) => {
                    setError("");
                    setFieldErrors({});
                    setAnswers((current) => ({ ...current, q1: "other", q1Other: event.target.value }));
                  }}
                  maxLength={80}
                  autoFocus
                  aria-invalid={fieldErrors.q1Other ? true : undefined}
                />
                {fieldErrors.q1Other ? (
                  <p className="lead-error" role="alert">
                    {fieldErrors.q1Other}
                  </p>
                ) : null}
              </label>
              <button type="button" className="lead-cta" onClick={continueOther}>
                Continue
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {step === "turnover" ? (
        <section className="lead-stage flex flex-1 flex-col" key="turnover">
          <p className="mb-2.5 text-[13px] uppercase tracking-[0.08em] text-[#9aa3b2]">Yearly turnover</p>
          <h1 className="lead-serif mb-5 text-[clamp(28px,7.4vw,38px)] leading-[1.12] tracking-[-0.02em]">
            {TURNOVER_PROMPT}
          </h1>
          <div className="grid gap-2.5">
            {TURNOVER_OPTIONS.map((option) => {
              const selected = answers.turnover === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`lead-choice${selected ? " is-on" : ""}`}
                  onClick={() => chooseTurnover(option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {step === "capture" ? (
        <section className="lead-stage flex flex-1 flex-col" key="capture">
          <h1 className="lead-serif mb-3 text-[clamp(34px,9vw,46px)] leading-[1.05] tracking-[-0.02em]">
            Your score is ready.
          </h1>
          <p className="mb-4 text-[#d5d0c4]">Where should we send your breakdown?</p>
          <form className="grid gap-3.5" onSubmit={reveal} noValidate>
            <label className="grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">First name</span>
              <input
                name="firstName"
                autoComplete="given-name"
                className={`lead-input${fieldErrors.firstName ? " is-invalid" : ""}`}
                value={firstName}
                onChange={(event) => {
                  setFirstName(event.target.value);
                  setFieldErrors((current) => ({ ...current, firstName: undefined }));
                }}
                aria-invalid={fieldErrors.firstName ? true : undefined}
              />
              {fieldErrors.firstName ? (
                <p className="lead-error" role="alert">
                  {fieldErrors.firstName}
                </p>
              ) : null}
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">Email</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                className={`lead-input${fieldErrors.email ? " is-invalid" : ""}`}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldErrors((current) => ({ ...current, email: undefined }));
                }}
                aria-invalid={fieldErrors.email ? true : undefined}
              />
              {fieldErrors.email ? (
                <p className="lead-error" role="alert">
                  {fieldErrors.email}
                </p>
              ) : null}
            </label>
            <PhoneField
              iso={phoneIso}
              value={phone}
              error={fieldErrors.phone}
              onIsoChange={(iso) => {
                setPhoneIso(iso);
                setFieldErrors((current) => ({ ...current, phone: undefined }));
              }}
              onValueChange={(value) => {
                setPhone(value);
                setFieldErrors((current) => ({ ...current, phone: undefined }));
              }}
            />
            <label className="grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">Website (optional)</span>
              <input
                name="website"
                autoComplete="url"
                inputMode="url"
                className="lead-input"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] text-[#9aa3b2]">Instagram handle (optional)</span>
              <input
                name="instagram"
                autoComplete="username"
                className="lead-input"
                value={instagram}
                onChange={(event) => setInstagram(event.target.value)}
              />
            </label>
            <label className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
              Company
              <input
                name="hp_field"
                tabIndex={-1}
                autoComplete="off"
                value={hpField}
                onChange={(event) => setHpField(event.target.value)}
              />
            </label>
            {error ? (
              <p className="lead-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              className="lead-cta mt-2"
              disabled={pending}
            >
              {pending ? "Opening your score…" : "Reveal my score"}
            </button>
          </form>
        </section>
      ) : null}

      {step === "result" && result ? (
        <section className="lead-stage flex flex-1 flex-col pb-4" key="result">
          <p className="mb-3.5 text-xs uppercase tracking-[0.18em] text-[#c8f542]">Your AI Readiness Score</p>
          <p className="lead-serif m-0 text-[clamp(84px,24vw,112px)] leading-[0.9] tracking-[-0.04em]">
            {result.score}
            <span className="ml-1 font-sans text-lg tracking-normal text-[#9aa3b2]"> / 100</span>
          </p>
          <p className="mb-1.5 mt-4 text-[22px]">{result.band.name}</p>
          <p className="m-0 text-[15px] text-[#9aa3b2]">{result.band.blurb}</p>

          {!saved ? (
            <div className="mt-6 border border-solid border-[#c8f542]/60 bg-[#10141c] px-4 py-4" role="alert">
              <p className="m-0 text-[15px] text-[#f4f1e8]">
                We couldn&apos;t save your details on our side, so Luke may not see your score. Try saving again, or book
                a call directly below.
              </p>
              <button
                type="button"
                className="lead-quiet mt-2 px-0 py-1.5 underline underline-offset-4"
                disabled={pending}
                onClick={() => {
                  void reveal();
                }}
              >
                {pending ? "Saving…" : "Try saving again"}
              </button>
              {error ? <p className="lead-form-error m-0 mt-1">{error}</p> : null}
            </div>
          ) : null}

          <article className="mt-6 border border-solid border-white/15 bg-[#10141c] px-4 py-5">
            <p className="mb-3 text-xs uppercase tracking-[0.18em] text-[#c8f542]">Your Fastest First Win</p>
            <h2 className="lead-serif mb-2.5 text-[26px] leading-[1.15]">{result.firstWin.title}</h2>
            <p className="mb-0 text-[#d5d0c4]">{result.firstWin.example}</p>
            <ol className="mt-3.5 list-decimal space-y-2 pl-5 text-[#f4f1e8]">
              {result.firstWin.steps.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </article>

          <article className="mt-4 border border-solid border-white/15 bg-[#10141c] px-4 py-5">
            <div className="score-call-head">
              <Image
                src="/photos/luke.jpg"
                alt="Luke"
                width={144}
                height={144}
                className="score-call-photo"
              />
              <h2 className="lead-serif m-0 text-[26px] leading-[1.15]">Want to walk through your score together?</h2>
            </div>
            <p className="mb-0 text-[#d5d0c4]">
              Book a free 30-minute call with Luke. Bring your score and we&apos;ll look at where custom software or AI
              agents can save you the most time or bring in more business — no pressure, no fluff.
            </p>
            <a
              className="lead-cta mt-4"
              href={result.bookingUrl}
              onClick={() => captureEvent("score_booking_clicked")}
            >
              Book a free 30-minute call
            </a>
          </article>

          <button
            type="button"
            className="lead-quiet mx-auto mt-7 px-2.5 py-2.5 underline underline-offset-4"
            onClick={() => {
              sound.unlock();
              sound.play("close");
              retake();
            }}
          >
            Retake check
          </button>
        </section>
      ) : null}
      <Link href="/privacy" className="lead-privacy">
        Privacy
      </Link>
    </div>
  );
}
