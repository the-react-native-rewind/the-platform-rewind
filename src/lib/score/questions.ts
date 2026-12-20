export const Q1_OPTIONS = [
  { id: "shop", label: "Shop, clinic, gym, or hospitality" },
  { id: "trades", label: "Trades or home services" },
  { id: "agency", label: "Agency, studio, or freelance" },
  { id: "online", label: "Online shop or software" },
  { id: "other", label: "Something else" },
] as const;

export const Q2_OPTIONS = [
  { id: 1, label: "15+ hours a week" },
  { id: 2, label: "8–14 hours a week" },
  { id: 3, label: "3–7 hours a week" },
  { id: 4, label: "Under 3 hours — almost everything repetitive is automated" },
] as const;

export const Q3_OPTIONS = [
  { id: 1, label: "Not at all yet" },
  { id: 2, label: "Random ChatGPT prompts here and there" },
  { id: 3, label: "A few scattered tools, nothing connected" },
  { id: 4, label: "AI agents and workflows are plugged directly into our real operations" },
] as const;

export const Q4_OPTIONS = [
  { id: 1, label: "Manual DMs, texts, or phone calls I answer myself" },
  { id: 2, label: "Lots of slow back-and-forth before anyone commits" },
  { id: 3, label: "Basic website or booking page, mostly manual follow-up" },
  { id: 4, label: "Smooth and automated — instant replies, booking, and follow-ups" },
] as const;

export const Q5_OPTIONS = [
  {
    id: "booking",
    label: "Website & lead/booking agent (turn visitors into booked customers automatically)",
  },
  {
    id: "admin",
    label: "Admin, inbox & accounting agent (clear emails, invoices, scheduling, and busywork)",
  },
  {
    id: "pipeline",
    label: "Custom software & pipeline automation (connect tools, emails, follow-ups, and delivery)",
  },
  {
    id: "marketing",
    label: "Marketing & content workflows (keep leads and content running consistently)",
  },
] as const;

export const Q6_OPTIONS = [
  { id: 1, label: "Just curious for now" },
  { id: 2, label: "Thinking about it in the next 3–6 months" },
  { id: 3, label: "In the next 1–3 months" },
  { id: 4, label: "Ready now if it's the right fit" },
] as const;

export const TURNOVER_OPTIONS = [
  { id: "under-50k", label: "Under £50k" },
  { id: "50-150k", label: "£50k to £150k" },
  { id: "150-500k", label: "£150k to £500k" },
  { id: "500k-1m", label: "£500k to £1 million" },
  { id: "1m-plus", label: "£1 million+" },
] as const;

export const TURNOVER_PROMPT = "What's your approximate yearly turnover?";

export const QUESTIONS = [
  {
    id: "q1",
    prompt: "What kind of business do you run?",
    options: Q1_OPTIONS,
  },
  {
    id: "q2",
    prompt: "How many hours a week do you or your team lose to repetitive admin, replies, scheduling, or manual work?",
    options: Q2_OPTIONS,
  },
  {
    id: "q3",
    prompt: "How is your business using AI today?",
    options: Q3_OPTIONS,
  },
  {
    id: "q4",
    prompt: "How smoothly do new leads go from finding you to booking or buying?",
    options: Q4_OPTIONS,
  },
  {
    id: "q5",
    prompt: "If you could hand ONE messy job to a custom AI system tomorrow, what would it be?",
    options: Q5_OPTIONS,
  },
  {
    id: "q6",
    prompt: "How soon are you looking to fix this?",
    options: Q6_OPTIONS,
  },
] as const;

export type Q1Id = (typeof Q1_OPTIONS)[number]["id"];
export type Q5Id = (typeof Q5_OPTIONS)[number]["id"];
export type TurnoverId = (typeof TURNOVER_OPTIONS)[number]["id"];
export type ScoreValue = 1 | 2 | 3 | 4;
export type QuestionId = (typeof QUESTIONS)[number]["id"];

export type ScoreAnswers = {
  q1: Q1Id;
  q1Other: string;
  q2: ScoreValue;
  q3: ScoreValue;
  q4: ScoreValue;
  q5: Q5Id;
  q6: ScoreValue;
  turnover: TurnoverId;
};

const Q1_IDS = new Set<string>(Q1_OPTIONS.map((option) => option.id));
const Q5_IDS = new Set<string>(Q5_OPTIONS.map((option) => option.id));
const TURNOVER_IDS = new Set<string>(TURNOVER_OPTIONS.map((option) => option.id));

export function isQ1Id(value: unknown): value is Q1Id {
  return typeof value === "string" && Q1_IDS.has(value);
}

export function isQ5Id(value: unknown): value is Q5Id {
  return typeof value === "string" && Q5_IDS.has(value);
}

export function isTurnoverId(value: unknown): value is TurnoverId {
  return typeof value === "string" && TURNOVER_IDS.has(value);
}

export function turnoverLabel(value: TurnoverId): string {
  return TURNOVER_OPTIONS.find((option) => option.id === value)?.label ?? value;
}

export function isScoreValue(value: unknown): value is ScoreValue {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export function labelFor(question: QuestionId, value: string | number): string {
  const found = QUESTIONS.find((item) => item.id === question);
  const option = found?.options.find((item) => item.id === value);
  return option?.label ?? String(value);
}

export function q1Label(answers: Pick<ScoreAnswers, "q1" | "q1Other">): string {
  if (answers.q1 === "other" && answers.q1Other) return answers.q1Other;
  return labelFor("q1", answers.q1);
}
