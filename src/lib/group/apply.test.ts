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
  primaryPlatforms: ["react-native"],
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
      primaryPlatforms: ["react-native"],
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
    expect(parsed).not.toHaveProperty("primaryPlatform");
  });

  it("accepts every primary platform and coding agent they pick", () => {
    const parsed = parseGroupApplication({
      ...valid,
      primaryPlatforms: ["react-native", "web", "games", "backend"],
      codingAgents: ["claude-code", "cursor", "codex", "copilot"],
    });
    expect(parsed).toMatchObject({
      primaryPlatforms: ["react-native", "web", "games", "backend"],
      codingAgents: ["claude-code", "cursor", "codex", "copilot"],
    });
  });

  it("accepts two primary platforms, games, and not sure yet", () => {
    const parsed = parseGroupApplication({
      ...valid,
      primaryPlatforms: ["games", "other"],
      codingAgents: ["other"],
      bottlenecks: ["ideation"],
    });
    expect(parsed).toMatchObject({
      primaryPlatforms: ["games", "other"],
      codingAgents: ["other"],
      bottlenecks: ["ideation"],
    });
    expect(parsed).not.toHaveProperty("mobileStack");
    expect(parsed).not.toHaveProperty("links");
    expect(parsed).not.toHaveProperty("primaryPlatform");
  });

  it("ignores leftover mobile stack, link, and single-platform fields from older clients", () => {
    const parsed = parseGroupApplication({
      ...valid,
      primaryPlatform: "react-native",
      mobileStack: ["eas-update", "revenuecat"],
      links: { linkedin: "linkedin.com/in/ada", x: "", github: "https://github.com/ada", project: "" },
    });
    expect(parsed).toMatchObject({
      primaryPlatforms: ["react-native"],
      codingAgents: ["claude-code", "cursor"],
    });
    expect(parsed).not.toHaveProperty("mobileStack");
    expect(parsed).not.toHaveProperty("links");
    expect(parsed).not.toHaveProperty("primaryPlatform");
  });

  it("rejects a missing email, a no on the commitment, and unknown picks", () => {
    expect(parseGroupApplication({ ...valid, email: "nope" })).toBe("Please enter a valid email address.");
    expect(parseGroupApplication({ ...valid, city: "" })).toBe("Please enter your city.");
    expect(parseGroupApplication({ ...valid, primaryPlatforms: [] })).toBe("Please pick at least one primary platform.");
    expect(parseGroupApplication({ ...valid, primaryPlatforms: ["mobile"] })).toBe("Please pick at least one primary platform.");
    expect(parseGroupApplication({ ...valid, codingAgents: [] })).toBe("Please pick at least one coding agent.");
    expect(parseGroupApplication({ ...valid, codingAgents: ["nope"] })).toBe("Please pick at least one coding agent.");
    expect(parseGroupApplication({ ...valid, wants: [] })).toBe("Please pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, wants: ["nope"] })).toBe("Please pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, bottlenecks: [] })).toBe("Please pick up to three bottlenecks.");
    expect(parseGroupApplication({ ...valid, bottlenecks: ["ideation", "building", "agents", "marketing"] })).toBe(
      "Please pick up to three bottlenecks.",
    );
    expect(parseGroupApplication({ ...valid, bottlenecks: ["seen"] })).toBe("Please pick up to three bottlenecks.");
    expect(parseGroupApplication({ ...valid, feedback: "no" })).toBe("Please choose yes if you can make that commitment.");
  });
});
