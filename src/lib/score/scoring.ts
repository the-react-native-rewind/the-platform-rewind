import type { ScoreAnswers, ScoreValue } from "./questions";

/** Current operations count a bit more than how soon they want to move. */
export const SCORE_WEIGHTS = {
  q2: 0.28,
  q3: 0.28,
  q4: 0.28,
  q6: 0.16,
} as const;

export type ReadinessBandId = "manual" | "early" | "system" | "autopilot";

export type ReadinessBand = {
  id: ReadinessBandId;
  name: string;
  blurb: string;
};

export const BANDS: Record<ReadinessBandId, ReadinessBand> = {
  manual: {
    id: "manual",
    name: "Manual Mode",
    blurb: "Big hours and leads sitting on the table.",
  },
  early: {
    id: "early",
    name: "Early Traction",
    blurb: "Solid base, ready for your first real AI system.",
  },
  system: {
    id: "system",
    name: "System Ready",
    blurb: "Primed to plug custom agents directly into growth.",
  },
  autopilot: {
    id: "autopilot",
    name: "Autopilot Leader",
    blurb: "Ahead of almost every small business.",
  },
};

function unit(value: ScoreValue): number {
  return (value - 1) / 3;
}

/** Maps Q2, Q3, Q4, and Q6 onto a 0–100 AI Readiness Score. */
export function readinessScore(answers: Pick<ScoreAnswers, "q2" | "q3" | "q4" | "q6">): number {
  const weighted =
    SCORE_WEIGHTS.q2 * unit(answers.q2) +
    SCORE_WEIGHTS.q3 * unit(answers.q3) +
    SCORE_WEIGHTS.q4 * unit(answers.q4) +
    SCORE_WEIGHTS.q6 * unit(answers.q6);
  return Math.round(weighted * 100);
}

export function bandForScore(score: number): ReadinessBand {
  if (score <= 39) return BANDS.manual;
  if (score <= 64) return BANDS.early;
  if (score <= 84) return BANDS.system;
  return BANDS.autopilot;
}
