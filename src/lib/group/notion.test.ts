import { describe, expect, it } from "vitest";
import type { GroupApplication } from "./apply";
import { whatsAppApplicationProperties } from "./notion";

const app: GroupApplication = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Manchester",
  country: "United Kingdom",
  workingOn: "A small app",
  primaryPlatforms: ["react-native", "web", "games"],
  codingAgents: ["claude-code", "cursor", "codex"],
  wants: ["feedback", "events"],
  wantsNote: "",
  bottlenecks: ["marketing"],
  bottleneckNote: "Hard to get a first look.",
  feedback: true,
};

describe("whatsAppApplicationProperties", () => {
  it("maps an application onto the WhatsApp applications database", () => {
    expect(whatsAppApplicationProperties(app)).toMatchObject({
      Name: { title: [{ text: { content: "Ada" } }] },
      Email: { email: "ada@example.com" },
      Workplace: { rich_text: [{ text: { content: "Independent" } }] },
      Platforms: {
        multi_select: [{ name: "React Native / Expo" }, { name: "Web / SaaS" }, { name: "Games / Unity" }],
      },
      "Coding agents": {
        multi_select: [{ name: "Claude Code" }, { name: "Cursor" }, { name: "Codex" }],
      },
      Wants: {
        multi_select: [{ name: "Feedback on what I'm building" }, { name: "Conference tickets and events" }],
      },
      Bottlenecks: { multi_select: [{ name: "Marketing & distribution" }] },
      "Bottleneck note": { rich_text: [{ text: { content: "Hard to get a first look." } }] },
      "Will show up": { checkbox: true },
      Status: { select: { name: "New" } },
    });
    expect(whatsAppApplicationProperties(app)).not.toHaveProperty("Wants note");
  });
});
