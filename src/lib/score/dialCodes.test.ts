import { describe, expect, it } from "vitest";
import { composePhone, DIAL_COUNTRIES, nationalPhoneDigits } from "./dialCodes";

describe("dial codes", () => {
  it("lists every country with a calling code", () => {
    expect(DIAL_COUNTRIES.length).toBeGreaterThan(200);
    expect(new Set(DIAL_COUNTRIES.map((country) => country.iso)).size).toBe(DIAL_COUNTRIES.length);
    expect(DIAL_COUNTRIES.every((country) => /^\d+$/.test(country.dial))).toBe(true);
  });

  it("builds an international number and strips a leading zero", () => {
    expect(nationalPhoneDigits("07700 900123", "44")).toBe("7700900123");
    expect(composePhone("GB", "07700 900123")).toBe("+44 7700900123");
    expect(composePhone("US", "4155552671")).toBe("+1 4155552671");
  });
});
