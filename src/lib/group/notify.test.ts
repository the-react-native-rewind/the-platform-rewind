import { describe, expect, it } from "vitest";
import type { GroupApplication } from "./apply";
import { groupLetter, notifyRecipients } from "./notify";

const app: GroupApplication = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Berlin",
  country: "Germany",
  workingOn: "A small app",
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
  wantsNote: "A reading group",
  bottlenecks: ["marketing", "feedback"],
  bottleneckNote: "Hard to get a first look.",
  feedback: true,
};

describe("group notify", () => {
  it("writes a readable letter and splits the inbox list", () => {
    const letter = groupLetter(app);
    expect(letter.subject).toBe("Group application: Ada");
    expect(letter.text).toContain("Ada <ada@example.com>");
    expect(letter.text).toContain("Berlin, Germany");
    expect(letter.text).toContain("LinkedIn: https://linkedin.com/in/ada");
    expect(letter.text).toContain("GitHub: https://github.com/ada");
    expect(letter.text).not.toContain("X:");
    expect(letter.text).toContain("React Native / Expo");
    expect(letter.text).toContain("Claude Code");
    expect(letter.text).toContain("Cursor");
    expect(letter.text).toContain("EAS Update");
    expect(letter.text).toContain("RevenueCat");
    expect(letter.text).toContain("Feedback on what I'm building");
    expect(letter.text).toContain("Conference tickets and events");
    expect(letter.text).toContain("A reading group");
    expect(letter.text).toContain("Marketing & distribution");
    expect(letter.text).toContain("Honest feedback");
    expect(letter.text).toContain("Hard to get a first look.");
    expect(letter.text).toContain("Will show up, introduce themselves, and give honest feedback: yes");
    expect(notifyRecipients({ GROUP_NOTIFY_TO: " a@b.com, c@d.com " } as unknown as NodeJS.ProcessEnv)).toEqual(["a@b.com", "c@d.com"]);
    expect(notifyRecipients({} as unknown as NodeJS.ProcessEnv)).toEqual(["luke@thereactnativerewind.com", "fran@thereactnativerewind.com"]);
  });

  it("omits the mobile stack section for non-mobile platforms", () => {
    const letter = groupLetter({ ...app, primaryPlatform: "web", mobileStack: [] });
    expect(letter.text).toContain("Web / SaaS");
    expect(letter.text).not.toContain("Mobile stack");
    expect(letter.text).not.toContain("EAS Update");
  });
});
