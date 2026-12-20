import { describe, expect, it } from "vitest";
import { normalizeLink, parseGroupApplication } from "./apply";

const valid = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Berlin",
  country: "Germany",
  workingOn: "A small app",
  links: { linkedin: "linkedin.com/in/ada", x: "", github: "https://github.com/ada", project: "" },
  primaryPlatform: "react-native",
  codingAgents: ["claude-code", "cursor"],
  mobileStack: ["eas-update", "revenuecat"],
  wants: ["feedback", "people", "events"],
  wantsNote: "",
  bottlenecks: ["marketing", "feedback"],
  bottleneckNote: "",
  feedback: "yes",
};

describe("normalizeLink", () => {
  it("adds https and keeps a URL that already has a scheme", () => {
    expect(normalizeLink("linkedin.com/in/ada")).toBe("https://linkedin.com/in/ada");
    expect(normalizeLink("https://github.com/ada")).toBe("https://github.com/ada");
    expect(normalizeLink("http://x.com/ada")).toBe("http://x.com/ada");
    expect(normalizeLink("")).toBe("");
  });

  it("rejects junk and non-http schemes", () => {
    expect(normalizeLink("not a url")).toBeNull();
    expect(normalizeLink("javascript:alert(1)")).toBeNull();
    expect(normalizeLink("localhost")).toBeNull();
  });
});

describe("parseGroupApplication", () => {
  it("stores a complete application and normalizes links", () => {
    const parsed = parseGroupApplication(valid);
    expect(parsed).toMatchObject({
      email: "ada@example.com",
      city: "Berlin",
      country: "Germany",
      links: {
        linkedin: "https://linkedin.com/in/ada",
        x: "",
        github: "https://github.com/ada",
        project: "",
      },
      primaryPlatform: "react-native",
      codingAgents: ["claude-code", "cursor"],
      mobileStack: ["eas-update", "revenuecat"],
      wants: ["feedback", "people", "events"],
      bottlenecks: ["marketing", "feedback"],
      feedback: true,
    });
    expect(parsed).not.toHaveProperty("moveForward");
    expect(parsed).not.toHaveProperty("agentic");
    expect(parsed).not.toHaveProperty("guestPost");
    expect(parsed).not.toHaveProperty("stack");
    expect(parsed).not.toHaveProperty("bottleneck");
  });

  it("accepts a non-mobile platform with an empty mobile stack", () => {
    const parsed = parseGroupApplication({
      ...valid,
      primaryPlatform: "web",
      mobileStack: [],
      codingAgents: ["codex"],
      bottlenecks: ["ideation"],
    });
    expect(parsed).toMatchObject({
      primaryPlatform: "web",
      codingAgents: ["codex"],
      mobileStack: [],
      bottlenecks: ["ideation"],
    });
  });

  it("accepts none of these yet as the only mobile stack pick", () => {
    const parsed = parseGroupApplication({ ...valid, mobileStack: ["none"] });
    expect(parsed).toMatchObject({ mobileStack: ["none"] });
  });

  it("rejects a missing email, no links, a no on the commitment, and unknown picks", () => {
    expect(parseGroupApplication({ ...valid, email: "nope" })).toBe("Enter a valid email address.");
    expect(parseGroupApplication({ ...valid, links: { linkedin: "", x: "", github: "", project: "" } })).toBe("Add at least one link.");
    expect(parseGroupApplication({ ...valid, links: { ...valid.links, github: "not a url" } })).toBe("Check the GitHub link.");
    expect(parseGroupApplication({ ...valid, city: "" })).toBe("Say which city you're in.");
    expect(parseGroupApplication({ ...valid, primaryPlatform: "" })).toBe("Pick your primary platform.");
    expect(parseGroupApplication({ ...valid, primaryPlatform: "mobile" })).toBe("Pick your primary platform.");
    expect(parseGroupApplication({ ...valid, codingAgents: [] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, codingAgents: ["claude-code", "cursor", "codex"] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, codingAgents: ["nope"] })).toBe("Pick one or two coding agents.");
    expect(parseGroupApplication({ ...valid, mobileStack: ["none", "eas-update"] })).toBe("Pick a mobile stack, or none of these yet.");
    expect(parseGroupApplication({ ...valid, mobileStack: ["nope"] })).toBe("Check the mobile stack picks.");
    expect(parseGroupApplication({ ...valid, primaryPlatform: "web", mobileStack: ["eas-update"] })).toBe(
      "Mobile stack only applies to mobile platforms.",
    );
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
