import { describe, expect, it } from "vitest";
import { parseGroupApplication } from "./apply";

const valid = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Berlin",
  country: "Germany",
  workingOn: "A small app",
  primaryPlatform: "react-native",
  codingAgents: ["claude-code", "cursor"],
  wants: ["feedback", "people", "events"],
  wantsNote: "",
  bottlenecks: ["marketing", "feedback"],
  bottleneckNote: "",
  feedback: "yes",
};

describe("parseGroupApplication", () => {
  it("stores a complete application", () => {
    const parsed = parseGroupApplication(valid);
    expect(parsed).toMatchObject({
      email: "ada@example.com",
      city: "Berlin",
      country: "Germany",
      workingOn: "A small app",
      primaryPlatform: "react-native",
      codingAgents: ["claude-code", "cursor"],
      wants: ["feedback", "people", "events"],
      bottlenecks: ["marketing", "feedback"],
      feedback: true,
    });
    expect(parsed).not.toHaveProperty("moveForward");
    expect(parsed).not.toHaveProperty("agentic");
    expect(parsed).not.toHaveProperty("guestPost");
    expect(parsed).not.toHaveProperty("stack");
    expect(parsed).not.toHaveProperty("bottleneck");
    expect(parsed).not.toHaveProperty("mobileStack");
    expect(parsed).not.toHaveProperty("links");
  });

  it("accepts a non-mobile platform with one coding agent", () => {
    const parsed = parseGroupApplication({
      ...valid,
      primaryPlatform: "web",
      codingAgents: ["codex"],
      bottlenecks: ["ideation"],
    });
    expect(parsed).toMatchObject({
      primaryPlatform: "web",
      codingAgents: ["codex"],
      bottlenecks: ["ideation"],
    });
    expect(parsed).not.toHaveProperty("mobileStack");
    expect(parsed).not.toHaveProperty("links");
  });

  it("ignores leftover mobile stack and link fields from older clients", () => {
    const parsed = parseGroupApplication({
      ...valid,
      mobileStack: ["eas-update", "revenuecat"],
      links: { linkedin: "linkedin.com/in/ada", x: "", github: "https://github.com/ada", project: "" },
    });
    expect(parsed).toMatchObject({
      primaryPlatform: "react-native",
      codingAgents: ["claude-code", "cursor"],
    });
    expect(parsed).not.toHaveProperty("mobileStack");
    expect(parsed).not.toHaveProperty("links");
  });

  it("rejects a missing email, a no on the commitment, and unknown picks", () => {
    expect(parseGroupApplication({ ...valid, email: "nope" })).toBe("Enter a valid email address.");
    expect(parseGroupApplication({ ...valid, city: "" })).toBe("Say which city you're in.");
    expect(parseGroupApplication({ ...valid, primaryPlatform: "" })).toBe("Pick your primary platform.");
    expect(parseGroupApplication({ ...valid, primaryPlatform: "mobile" })).toBe("Pick your primary platform.");
    expect(parseGroupApplication({ ...valid, codingAgents: [] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, codingAgents: ["claude-code", "cursor", "codex"] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, codingAgents: ["nope"] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, wants: [] })).toBe("Pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, wants: ["nope"] })).toBe("Pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, bottlenecks: [] })).toBe("Pick up to three bottlenecks.");
    expect(parseGroupApplication({ ...valid, bottlenecks: ["ideation", "building", "agents", "marketing"] })).toBe(
      "Pick up to three bottlenecks.",
    );
    expect(parseGroupApplication({ ...valid, bottlenecks: ["seen"] })).toBe("Pick up to three bottlenecks.");
    expect(parseGroupApplication({ ...valid, feedback: "no" })).toBe("We need a yes on this before we can review the application.");
  });
});
