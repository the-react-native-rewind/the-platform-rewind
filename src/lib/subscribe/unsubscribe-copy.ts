export type UnsubscribeNewsletter = "rnr" | "arw" | "all";

export const UNSUBSCRIBE_SOURCES = ["welcome", "broadcast", "website", "unknown"] as const;
export type UnsubscribeSource = (typeof UNSUBSCRIBE_SOURCES)[number];

export const UNSUBSCRIBE_REASONS = [
  "Too many emails",
  "Not relevant anymore",
  "Content wasn't what I expected",
  "Signed up by mistake",
  "Other",
] as const;
export type UnsubscribeReason = (typeof UNSUBSCRIBE_REASONS)[number];

export const NEWSLETTER_LABEL: Record<UnsubscribeNewsletter, string> = {
  rnr: "The React Native Rewind",
  arw: "The Agentic Rewind",
  all: "All Rewind Newsletters",
};

export const SOURCE_LABEL: Record<UnsubscribeSource, string> = {
  welcome: "Welcome Series",
  broadcast: "Broadcast",
  website: "Website",
  unknown: "Unknown",
};

export function isUnsubscribeNewsletter(value: string): value is UnsubscribeNewsletter {
  return value === "rnr" || value === "arw" || value === "all";
}

export function isUnsubscribeReason(value: unknown): value is UnsubscribeReason {
  return typeof value === "string" && (UNSUBSCRIBE_REASONS as readonly string[]).includes(value);
}
