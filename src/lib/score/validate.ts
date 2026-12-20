import { normalizeEmail } from "@/lib/email";
import {
  isQ1Id,
  isQ5Id,
  isScoreValue,
  isTurnoverId,
  type ScoreAnswers,
} from "./questions";

export type UtmParams = {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
};

export type ScoreSubmission = {
  firstName: string;
  email: string;
  phone: string;
  website: string;
  instagram: string;
  answers: ScoreAnswers;
  utm: UtmParams;
};

const NAME_MAX = 80;
const PHONE_MAX = 40;
const WEBSITE_MAX = 200;
const INSTAGRAM_MAX = 40;
const Q1_OTHER_MAX = 80;
const UTM_MAX = 120;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function optionalText(value: unknown, max: number): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

function utmValue(value: unknown): string {
  return optionalText(value, UTM_MAX);
}

function normalizePhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > PHONE_MAX) return null;
  if (!/^[+\d][\d\s()./-]*$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return trimmed;
}

function optionalWebsite(value: unknown): string {
  const text = optionalText(value, WEBSITE_MAX);
  return text.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function optionalInstagram(value: unknown): string {
  const text = optionalText(value, INSTAGRAM_MAX + 1);
  return text.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/$/, "");
}

export function parseScoreSubmission(body: Record<string, unknown>): ScoreSubmission | string {
  const firstName = cleanText(body.firstName, NAME_MAX);
  if (!firstName) return "Please enter your first name.";

  const email = normalizeEmail(body.email);
  if (!email) return "Please enter a valid email address.";

  const phone = normalizePhone(body.phone);
  if (!phone) return "Please enter a valid phone number.";

  const website = optionalWebsite(body.website);
  const instagram = optionalInstagram(body.instagram);

  const answers = body.answers;
  if (!answers || typeof answers !== "object") return "Please answer all 6 questions.";
  const raw = answers as Record<string, unknown>;

  if (!isQ1Id(raw.q1) || !isScoreValue(raw.q2) || !isScoreValue(raw.q3) || !isScoreValue(raw.q4) || !isQ5Id(raw.q5) || !isScoreValue(raw.q6)) {
    return "Please answer all 6 questions.";
  }

  if (!isTurnoverId(raw.turnover)) return "Please pick your yearly turnover.";

  const q1Other = raw.q1 === "other" ? cleanText(raw.q1Other, Q1_OTHER_MAX) : "";
  if (raw.q1 === "other" && !q1Other) return "Please enter what kind of business you run.";

  const utmSource = body.utm && typeof body.utm === "object" ? (body.utm as Record<string, unknown>) : body;

  return {
    firstName,
    email,
    phone,
    website,
    instagram,
    answers: {
      q1: raw.q1,
      q1Other: q1Other ?? "",
      q2: raw.q2,
      q3: raw.q3,
      q4: raw.q4,
      q5: raw.q5,
      q6: raw.q6,
      turnover: raw.turnover,
    },
    utm: {
      utm_source: utmValue(utmSource.utm_source),
      utm_medium: utmValue(utmSource.utm_medium),
      utm_campaign: utmValue(utmSource.utm_campaign),
      utm_content: utmValue(utmSource.utm_content),
    },
  };
}
