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

export const GROUP_STACK = [
  { id: "mobile", label: "React Native / Mobile" },
  { id: "web", label: "Web / Full-stack" },
  { id: "ai", label: "AI / Agents" },
  { id: "indie", label: "Indie / Founder" },
  { id: "design", label: "Design / Product" },
  { id: "backend", label: "Backend / Infra" },
] as const;

export const GROUP_BOTTLENECKS = [
  { id: "shipping", label: "Shipping consistently" },
  { id: "time", label: "Finding the hours" },
  { id: "seen", label: "Getting the work seen" },
  { id: "next", label: "Knowing what to build next" },
  { id: "agents", label: "Working well with agents" },
  { id: "feedback", label: "Getting honest feedback" },
  { id: "income", label: "Turning it into income" },
  { id: "other", label: "Something else" },
] as const;

const WANT_IDS = new Set<string>(GROUP_WANTS.map((item) => item.id));
const STACK_IDS = new Set<string>(GROUP_STACK.map((item) => item.id));
const BOTTLENECK_IDS = new Set<string>(GROUP_BOTTLENECKS.map((item) => item.id));

export type GroupLinkId = (typeof GROUP_LINKS)[number]["id"];
export type GroupLinks = Record<GroupLinkId, string>;

export type GroupApplication = {
  name: string;
  email: string;
  workplace: string;
  role: string;
  city: string;
  country: string;
  workingOn: string;
  links: GroupLinks;
  stack: string[];
  wants: string[];
  wantsNote: string;
  bottleneck: string;
  bottleneckNote: string;
  feedback: boolean;
};

const TEXT = 240;
const PLACE = 80;
const PARAGRAPH = 1200;
const NOTE = 400;
const LINK = 300;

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

function picks(value: unknown, allowed: Set<string>): string[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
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
  const stack = picks(body.stack, STACK_IDS);
  if (!stack) return "Pick at least one thing you mostly build with.";
  const wants = picks(body.wants, WANT_IDS);
  if (!wants) return "Pick at least one thing you want from the group.";
  const wantsNote = optionalParagraph(body.wantsNote);
  if (wantsNote === null) return "Keep the extra note shorter.";
  const bottleneck = pickOne(body.bottleneck, BOTTLENECK_IDS);
  if (!bottleneck) return "Pick your biggest bottleneck.";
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
    stack,
    wants,
    wantsNote,
    bottleneck,
    bottleneckNote,
    feedback,
  };
}
