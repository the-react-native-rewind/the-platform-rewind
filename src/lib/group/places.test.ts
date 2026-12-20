import { describe, expect, it } from "vitest";
import { citySuggestions, countrySuggestions, resolveCountry } from "./places";

describe("places", () => {
  it("resolves country names and common aliases", () => {
    expect(resolveCountry("united kingdom")).toBe("United Kingdom");
    expect(resolveCountry("UK")).toBe("United Kingdom");
    expect(resolveCountry("usa")).toBe("United States");
    expect(resolveCountry("Narnia")).toBeNull();
  });

  it("finds countries and cities as you type", () => {
    expect(countrySuggestions("uk")).toContain("United Kingdom");
    expect(countrySuggestions("germ")).toEqual(["Germany"]);
    expect(citySuggestions("United Kingdom", "manch", { "United Kingdom": ["London", "Manchester", "Leeds"] })).toEqual([
      "Manchester",
    ]);
  });
});
