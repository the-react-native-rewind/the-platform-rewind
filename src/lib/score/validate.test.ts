import { describe, expect, it } from "vitest";
import { parseScoreSubmission } from "./validate";

const valid = {
  firstName: "Ada",
  email: "Ada@Example.com",
  phone: "+34 600 111 222",
  website: "https://ada.studio/",
  instagram: "@ada.studio",
  answers: { q1: "agency", q1Other: "", q2: 2, q3: 3, q4: 2, q5: "admin", q6: 4, turnover: "50-150k" },
  utm: {
    utm_source: "instagram",
    utm_medium: "reel",
    utm_campaign: "score",
    utm_content: "hook-a",
  },
};

describe("parseScoreSubmission", () => {
  it("accepts a complete lead and normalizes the email", () => {
    const parsed = parseScoreSubmission(valid);
    expect(parsed).toMatchObject({
      firstName: "Ada",
      email: "ada@example.com",
      phone: "+34 600 111 222",
      website: "ada.studio",
      instagram: "ada.studio",
      answers: valid.answers,
      utm: valid.utm,
    });
  });

  it("rejects a missing name, email, or answer", () => {
    expect(parseScoreSubmission({ ...valid, firstName: "  " })).toBe("Please enter your first name.");
    expect(parseScoreSubmission({ ...valid, email: "not-an-email" })).toBe("Please enter a valid email address.");
    expect(parseScoreSubmission({ ...valid, phone: "12" })).toBe("Please enter a valid phone number.");
    expect(parseScoreSubmission({ ...valid, answers: { ...valid.answers, q6: 9 } })).toBe("Please answer all 6 questions.");
    expect(parseScoreSubmission({ ...valid, answers: { ...valid.answers, turnover: "maybe" } })).toBe(
      "Please pick your yearly turnover.",
    );
  });

  it("requires typed text when the business type is something else", () => {
    expect(parseScoreSubmission({ ...valid, answers: { ...valid.answers, q1: "other", q1Other: "  " } })).toBe(
      "Please enter what kind of business you run.",
    );
    expect(parseScoreSubmission({ ...valid, answers: { ...valid.answers, q1: "other", q1Other: "Dog walker" } })).toMatchObject({
      answers: { q1: "other", q1Other: "Dog walker" },
    });
  });
});
