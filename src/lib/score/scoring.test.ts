import { describe, expect, it } from "vitest";
import { bandForScore, readinessScore } from "./scoring";

describe("readinessScore", () => {
  it("maps the lowest and highest answers to 0 and 100", () => {
    expect(readinessScore({ q2: 1, q3: 1, q4: 1, q6: 1 })).toBe(0);
    expect(readinessScore({ q2: 4, q3: 4, q4: 4, q6: 4 })).toBe(100);
  });

  it("weights current operations more than urgency", () => {
    const readyNow = readinessScore({ q2: 1, q3: 1, q4: 1, q6: 4 });
    const fullySetUp = readinessScore({ q2: 4, q3: 4, q4: 4, q6: 1 });
    expect(readyNow).toBe(16);
    expect(fullySetUp).toBe(84);
    expect(fullySetUp).toBeGreaterThan(readyNow);
  });

  it("puts scores in the right readiness bands", () => {
    expect(bandForScore(0).name).toBe("Manual Mode");
    expect(bandForScore(39).name).toBe("Manual Mode");
    expect(bandForScore(40).name).toBe("Early Traction");
    expect(bandForScore(64).name).toBe("Early Traction");
    expect(bandForScore(65).name).toBe("System Ready");
    expect(bandForScore(84).name).toBe("System Ready");
    expect(bandForScore(85).name).toBe("Autopilot Leader");
    expect(bandForScore(100).name).toBe("Autopilot Leader");
  });
});
