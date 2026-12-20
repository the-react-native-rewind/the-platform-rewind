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
  primaryPlatforms: ["react-native", "web"],
  codingAgents: ["claude-code", "cursor"],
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
    expect(letter.text).not.toContain("Links");
    expect(letter.text).not.toContain("LinkedIn");
    expect(letter.text).not.toContain("GitHub");
    expect(letter.text).toContain("Primary platforms");
    expect(letter.text).toContain("React Native / Expo");
    expect(letter.text).toContain("Web / SaaS");
    expect(letter.text).toContain("Claude Code");
    expect(letter.text).toContain("Cursor");
    expect(letter.text).not.toContain("Mobile stack");
    expect(letter.text).not.toContain("EAS Update");
    expect(letter.text).not.toContain("RevenueCat");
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

  it("lists games and the unsure platform option in the letter", () => {
    const letter = groupLetter({ ...app, primaryPlatforms: ["games", "other"], codingAgents: ["other"] });
    expect(letter.text).toContain("Games / Unity");
    expect(letter.text).toContain("Other / Not sure yet");
    expect(letter.text).toContain("Other / None yet");
    expect(letter.text).toContain("Coding agents");
    expect(letter.text).not.toContain("Mobile stack");
    expect(letter.text).not.toContain("EAS Update");
  });
});
