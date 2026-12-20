import { bookingUrl } from "./booking";
import { firstWinFor, type FirstWin } from "./recommendations";
import { bandForScore, readinessScore, type ReadinessBand } from "./scoring";
import type { ScoreAnswers } from "./questions";

export type ScoreResult = {
  score: number;
  band: ReadinessBand;
  firstWin: FirstWin;
  bookingUrl: string;
};

export function buildScoreResult(answers: ScoreAnswers, env: NodeJS.ProcessEnv = process.env): ScoreResult {
  const score = readinessScore(answers);
  return {
    score,
    band: bandForScore(score),
    firstWin: firstWinFor(answers.q5),
    bookingUrl: bookingUrl(env),
  };
}
