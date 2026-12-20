import { normalizeEmail } from "@/lib/email";

export const GROUP_WANTS = [
  { id: "feedback", label: "Feedback on what I'm building" },
  { id: "agents", label: "Adapting how I work with agents" },
  { id: "audience", label: "Getting my work in front of people" },
  { id: "people", label: "Meeting other developers" },
  { id: "writing", label: "Writing for The Platform Rewind" },
  { id: "events", label: "Conference tickets and events" },
] as const;

export const GROUP_LINKS = [
  { id: "linkedin", label: "LinkedIn", placeholder: "linkedin.com/in/you" },
  { id: "x", label: "X", placeholder: "x.com/you" },
  { id: "github", label: "GitHub", placeholder: "github.com/you" },
  { id: "project", label: "Project URL", placeholder: "your-project.com" },
] as const;

export const GROUP_PLATFORMS = [
  { id: "react-native", label: "React Native / Expo" },
  { id: "native", label: "Native iOS / Android" },
  { id: "web", label: "Web / SaaS" },
  { id: "backend", label: "Backend / Infra" },
  { id: "other", label: "Other" },
] as const;

export const GROUP_AGENTS = [
  { id: "claude-code", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "codex", label: "Codex" },
  { id: "copilot", label: "Copilot" },
  { id: "windsurf", label: "Windsurf" },
  { id: "other", label: "Other" },
] as const;

export const GROUP_MOBILE_STACK = [
  { id: "eas-update", label: "EAS Update" },
  { id: "codepush", label: "CodePush / other OTA" },
  { id: "ci", label: "Bitrise / Codemagic" },
  { id: "revenuecat", label: "RevenueCat" },
  { id: "none", label: "None of these yet" },
] as const;

export const GROUP_BOTTLENECKS = [
  { id: "ideation", label: "Ideation" },
  { id: "building", label: "Building & shipping" },
  { id: "agents", label: "Working with agents" },
  { id: "marketing", label: "Marketing & distribution" },
  { id: "networking", label: "Networking" },
  { id: "feedback", label: "Honest feedback" },
  { id: "monetization", label: "Monetization" },
  { id: "other", label: "Something else" },
] as const;

export const MAX_CODING_AGENTS = 2;
export const MAX_BOTTLENECKS = 3;
export const MOBILE_STACK_NONE = "none";

const WANT_IDS = new Set<string>(GROUP_WANTS.map((item) => item.id));
const PLATFORM_IDS = new Set<string>(GROUP_PLATFORMS.map((item) => item.id));
const AGENT_IDS = new Set<string>(GROUP_AGENTS.map((item) => item.id));
const MOBILE_STACK_IDS = new Set<string>(GROUP_MOBILE_STACK.map((item) => item.id));
const BOTTLENECK_IDS = new Set<string>(GROUP_BOTTLENECKS.map((item) => item.id));
const MOBILE_PLATFORM_IDS = new Set(["react-native", "native"]);

export type GroupLinkId = (typeof GROUP_LINKS)[number]["id"];
export type GroupLinks = Record<GroupLinkId, string>;
export type GroupPlatformId = (typeof GROUP_PLATFORMS)[number]["id"];

export type GroupApplication = {
  name: string;
  email: string;
  workplace: string;
  role: string;
  city: string;
  country: string;
  workingOn: string;
  links: GroupLinks;
  primaryPlatform: GroupPlatformId;
  codingAgents: string[];
  mobileStack: string[];
  wants: string[];
  wantsNote: string;
  bottlenecks: string[];
  bottleneckNote: string;
  feedback: boolean;
};

const TEXT = 240;
const PLACE = 80;
const PARAGRAPH = 1200;
const NOTE = 400;
const LINK = 300;

export function isMobilePlatform(id: string | null | undefined): boolean {
  return typeof id === "string" && MOBILE_PLATFORM_IDS.has(id);
}

function text(value: unknown, max = TEXT): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function paragraph(value: unknown, max = PARAGRAPH): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\r\n/g, "\n").trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function optionalParagraph(value: unknown, max = PARAGRAPH): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\r\n/g, "\n").trim();
  if (trimmed.length > max) return null;
  return trimmed;
}

function picks(value: unknown, allowed: Set<string>, max?: number): string[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (max !== undefined && value.length > max) return null;
  const picked = value.filter((item): item is string => typeof item === "string" && allowed.has(item));
  if (picked.length !== value.length || new Set(picked).size !== picked.length) return null;
  return picked;
}

function optionalPicks(value: unknown, allowed: Set<string>): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  if (value.length === 0) return [];
  const picked = value.filter((item): item is string => typeof item === "string" && allowed.has(item));
  if (picked.length !== value.length || new Set(picked).size !== picked.length) return null;
  return picked;
}

function pickOne(value: unknown, allowed: Set<string>): string | null {
  return typeof value === "string" && allowed.has(value) ? value : null;
}

function flag(value: unknown): boolean | null {
  if (value === true || value === "yes") return true;
  if (value === false || value === "no") return false;
  return null;
}

/** Accepts a URL with or without a scheme, then stores a clean http(s) href. Empty stays empty. */
export function normalizeLink(value: unknown): string | null {
  if (value == null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > LINK || /\s/.test(trimmed)) return null;
  const withProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    url.hash = "";
    const href = url.toString();
    return href.endsWith("/") && url.pathname === "/" && !url.search ? href.slice(0, -1) : href;
  } catch {
    return null;
  }
}

function parseLinks(value: unknown): GroupLinks | string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "Add at least one link.";
  const body = value as Record<string, unknown>;
  const links = { linkedin: "", x: "", github: "", project: "" } satisfies GroupLinks;
  let any = false;
  for (const item of GROUP_LINKS) {
    const normalized = normalizeLink(body[item.id]);
    if (normalized === null) return `Check the ${item.label} link.`;
    links[item.id] = normalized;
    if (normalized) any = true;
  }
  if (!any) return "Add at least one link.";
  return links;
}

function parseMobileStack(value: unknown, platform: string): string[] | string {
  if (!isMobilePlatform(platform)) {
    if (value == null) return [];
    if (Array.isArray(value) && value.length === 0) return [];
    return "Mobile stack only applies to mobile platforms.";
  }
  const stack = optionalPicks(value, MOBILE_STACK_IDS);
  if (stack === null) return "Check the mobile stack picks.";
  if (stack.includes(MOBILE_STACK_NONE) && stack.length > 1) {
    return "Pick a mobile stack, or none of these yet.";
  }
  return stack;
}

/** Parses a finished group application. Showing up is a real yes, not a courtesy checkbox. */
export function parseGroupApplication(body: Record<string, unknown>): GroupApplication | string {
  const name = text(body.name, 80);
  if (!name) return "Enter your name.";
  const email = normalizeEmail(body.email);
  if (!email) return "Enter a valid email address.";
  const workplace = text(body.workplace, 120);
  if (!workplace) return "Say where you work.";
  const role = text(body.role, 120);
  if (!role) return "Say what you do.";
  const city = text(body.city, PLACE);
  if (!city) return "Say which city you're in.";
  const country = text(body.country, PLACE);
  if (!country) return "Say which country you're in.";
  const workingOn = paragraph(body.workingOn);
  if (!workingOn) return "Say what you're working on.";
  const links = parseLinks(body.links);
  if (typeof links === "string") return links;
  const primaryPlatform = pickOne(body.primaryPlatform, PLATFORM_IDS) as GroupPlatformId | null;
  if (!primaryPlatform) return "Pick your primary platform.";
  const codingAgents = picks(body.codingAgents, AGENT_IDS, MAX_CODING_AGENTS);
  if (!codingAgents) return "Pick one or two coding agents.";
  const mobileStack = parseMobileStack(body.mobileStack, primaryPlatform);
  if (typeof mobileStack === "string") return mobileStack;
  const wants = picks(body.wants, WANT_IDS);
  if (!wants) return "Pick at least one thing you want from the group.";
  const wantsNote = optionalParagraph(body.wantsNote);
  if (wantsNote === null) return "Keep the extra note shorter.";
  const bottlenecks = picks(body.bottlenecks, BOTTLENECK_IDS, MAX_BOTTLENECKS);
  if (!bottlenecks) return "Pick up to three bottlenecks.";
  const bottleneckNote = optionalParagraph(body.bottleneckNote, NOTE);
  if (bottleneckNote === null) return "Keep the bottleneck note shorter.";
  const feedback = flag(body.feedback);
  if (feedback === null) return "Say whether you'll show up.";
  if (!feedback) return "We need a yes on this before we can review the application.";
  return {
    name,
    email,
    workplace,
    role,
    city,
    country,
    workingOn,
    links,
    primaryPlatform,
    codingAgents,
    mobileStack,
    wants,
    wantsNote,
    bottlenecks,
    bottleneckNote,
    feedback,
  };
}
