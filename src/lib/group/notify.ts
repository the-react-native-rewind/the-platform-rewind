import {
  GROUP_AGENTS,
  GROUP_BOTTLENECKS,
  GROUP_LINKS,
  GROUP_MOBILE_STACK,
  GROUP_PLATFORMS,
  GROUP_WANTS,
  isMobilePlatform,
  type GroupApplication,
} from "@/lib/group/apply";
import { providerRequest } from "@/lib/subscribe/http";

function label(list: readonly { id: string; label: string }[], id: string): string {
  return list.find((item) => item.id === id)?.label ?? id;
}

function linesFor(list: readonly { id: string; label: string }[], ids: string[]): string {
  return ids.map((id) => label(list, id)).join("\n");
}

/** Plain letter Luke and Fran can read in an inbox. */
export function groupLetter(app: GroupApplication): { subject: string; text: string } {
  const links = GROUP_LINKS.filter((item) => app.links[item.id]).map((item) => `${item.label}: ${app.links[item.id]}`);
  const mobile = isMobilePlatform(app.primaryPlatform);
  return {
    subject: `Group application: ${app.name}`,
    text: [
      `${app.name} <${app.email}>`,
      `${app.role} at ${app.workplace}`,
      `${app.city}, ${app.country}`,
      "",
      "Links",
      ...links,
      "",
      "Working on",
      app.workingOn,
      "",
      "Primary platform",
      label(GROUP_PLATFORMS, app.primaryPlatform),
      "",
      "Coding agents",
      linesFor(GROUP_AGENTS, app.codingAgents),
      ...(mobile
        ? ["", "Mobile stack", app.mobileStack.length ? linesFor(GROUP_MOBILE_STACK, app.mobileStack) : "None selected"]
        : []),
      "",
      "Wants from the group",
      linesFor(GROUP_WANTS, app.wants),
      app.wantsNote ? `\n${app.wantsNote}` : "",
      "",
      "Bottlenecks",
      linesFor(GROUP_BOTTLENECKS, app.bottlenecks),
      app.bottleneckNote ? `\n${app.bottleneckNote}` : "",
      "",
      `Will show up, introduce themselves, and give honest feedback: ${app.feedback ? "yes" : "no"}`,
    ]
      .filter((line) => line !== "")
      .join("\n"),
  };
}

const DEFAULT_INBOXES = ["luke@thereactnativerewind.com", "fran@thereactnativerewind.com"];

export function notifyRecipients(env: NodeJS.ProcessEnv): string[] {
  const set = env.GROUP_NOTIFY_TO?.trim();
  const raw = set ? set.split(",") : DEFAULT_INBOXES;
  return raw.map((item) => item.trim()).filter(Boolean);
}

/** Sends one email to every address in GROUP_NOTIFY_TO. Skips when mail is not configured. */
export async function emailGroupSignup(app: GroupApplication, env: NodeJS.ProcessEnv = process.env): Promise<"sent" | "skipped" | "failed"> {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.CONFIRM_FROM?.trim();
  const to = notifyRecipients(env);
  if (!key || !from || to.length === 0) return "skipped";

  const letter = groupLetter(app);
  try {
    const sent = await providerRequest("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ from, to, subject: letter.subject, text: letter.text }),
    });
    return sent.status >= 200 && sent.status < 300 ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
