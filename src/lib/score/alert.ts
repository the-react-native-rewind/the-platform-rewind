import "server-only";
import { providerRequest } from "@/lib/subscribe/http";
import type { ScoreResult } from "./result";
import type { ScoreSubmission } from "./validate";

const DEFAULT_INBOXES = ["luke@thereactnativerewind.com", "fran@thereactnativerewind.com"];

export function alertRecipients(env: NodeJS.ProcessEnv): string[] {
  const set = env.GROUP_NOTIFY_TO?.trim();
  const raw = set ? set.split(",") : DEFAULT_INBOXES;
  return raw.map((item) => item.trim()).filter(Boolean);
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Plain letter so a lead Notion did not save still reaches Luke and Fran. */
export function scoreAlertLetter(lead: ScoreSubmission, result: ScoreResult, notion: string): { subject: string; text: string } {
  const utm = Object.entries(lead.utm ?? {})
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}`);
  const lines = [
    `Notion write ${notion}. Add this lead by hand.`,
    "",
    `${lead.firstName} <${lead.email}>`,
    `Phone: ${lead.phone}`,
    ...(lead.website ? [`Website: ${lead.website}`] : []),
    ...(lead.instagram ? [`Instagram: ${lead.instagram}`] : []),
    "",
    `Score: ${result.score}/100 (${result.band.name})`,
    `First win: ${result.firstWin.title}`,
    "",
    `Answers: ${JSON.stringify(lead.answers)}`,
    ...(utm.length ? ["", ...utm] : []),
  ];
  return {
    subject: oneLine(`Score lead NOT saved in Notion: ${lead.firstName} (${result.score}/100)`),
    text: lines.join("\n"),
  };
}

/** Sends the fallback alert. Never throws. */
export async function emailScoreAlert(
  lead: ScoreSubmission,
  result: ScoreResult,
  notion: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<"sent" | "skipped" | "failed"> {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.CONFIRM_FROM?.trim();
  const to = alertRecipients(env);
  if (!key || !from || to.length === 0) return "skipped";
  try {
    const letter = scoreAlertLetter(lead, result, notion);
    const sent = await providerRequest("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ from, to, reply_to: lead.email, subject: letter.subject, text: letter.text }),
    });
    return sent.status >= 200 && sent.status < 300 ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
