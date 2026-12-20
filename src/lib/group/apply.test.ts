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
  stack: ["mobile", "ai"],
  wants: ["feedback", "people", "events"],
  wantsNote: "",
  bottleneck: "seen",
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
      stack: ["mobile", "ai"],
      wants: ["feedback", "people", "events"],
      bottleneck: "seen",
      feedback: true,
    });
    expect(parsed).not.toHaveProperty("moveForward");
    expect(parsed).not.toHaveProperty("agentic");
    expect(parsed).not.toHaveProperty("guestPost");
  });

  it("rejects a missing email, no links, a no on the commitment, and unknown picks", () => {
    expect(parseGroupApplication({ ...valid, email: "nope" })).toBe("Enter a valid email address.");
    expect(parseGroupApplication({ ...valid, links: { linkedin: "", x: "", github: "", project: "" } })).toBe("Add at least one link.");
    expect(parseGroupApplication({ ...valid, links: { ...valid.links, github: "not a url" } })).toBe("Check the GitHub link.");
    expect(parseGroupApplication({ ...valid, city: "" })).toBe("Say which city you're in.");
    expect(parseGroupApplication({ ...valid, stack: [] })).toBe("Pick at least one thing you mostly build with.");
    expect(parseGroupApplication({ ...valid, wants: [] })).toBe("Pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, wants: ["nope"] })).toBe("Pick at least one thing you want from the group.");
    expect(parseGroupApplication({ ...valid, bottleneck: "" })).toBe("Pick your biggest bottleneck.");
    expect(parseGroupApplication({ ...valid, feedback: "no" })).toBe("We need a yes on this before we can review the application.");
  });
});
