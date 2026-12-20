import { describe, expect, it } from "vitest";
import { buildScoreResult } from "./result";
import { scoreLeadProperties } from "./notion";
import type { ScoreSubmission } from "./validate";

const submission: ScoreSubmission = {
  firstName: "Ada",
  email: "ada@example.com",
  phone: "+44 7700900123",
  website: "ada.studio",
  instagram: "ada.studio",
  answers: { q1: "other", q1Other: "Dog walker", q2: 2, q3: 3, q4: 2, q5: "admin", q6: 4, turnover: "50-150k" },
  utm: { utm_source: "instagram", utm_medium: "reel", utm_campaign: "score", utm_content: "hook-a" },
};

describe("scoreLeadProperties", () => {
  it("maps a complete lead onto the Score leads database", () => {
    const result = buildScoreResult(submission.answers);
    const properties = scoreLeadProperties(submission, result);
    expect(properties).toMatchObject({
      Name: { title: [{ text: { content: "Ada" } }] },
      Email: { email: "ada@example.com" },
      Phone: { phone_number: "+44 7700900123" },
      Website: { url: "https://ada.studio" },
      Instagram: { rich_text: [{ text: { content: "ada.studio" } }] },
      "Business type": { select: { name: "Something else" } },
      "Business type note": { rich_text: [{ text: { content: "Dog walker" } }] },
      Score: { number: result.score },
      Band: { select: { name: result.band.name } },
      Urgency: { select: { name: "Ready now" } },
      Priority: { select: { name: "Admin" } },
      Q2: { rich_text: [{ text: { content: "8–14 hours a week" } }] },
      Status: { select: { name: "New" } },
      "UTM source": { rich_text: [{ text: { content: "instagram" } }] },
    });
  });

  it("omits empty optional website, Instagram, note, and UTM fields", () => {
    const properties = scoreLeadProperties(
      {
        ...submission,
        website: "",
        instagram: "",
        answers: { ...submission.answers, q1: "shop", q1Other: "" },
        utm: { utm_source: "", utm_medium: "", utm_campaign: "", utm_content: "" },
      },
      buildScoreResult({ ...submission.answers, q1: "shop", q1Other: "" }),
    );
    expect(properties).not.toHaveProperty("Website");
    expect(properties).not.toHaveProperty("Instagram");
    expect(properties).not.toHaveProperty("Business type note");
    expect(properties).not.toHaveProperty("UTM source");
    expect(properties["Business type"]).toEqual({ select: { name: "Shop/clinic/gym/hospitality" } });
  });
});
