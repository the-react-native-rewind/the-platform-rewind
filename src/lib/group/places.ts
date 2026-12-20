import { DIAL_COUNTRIES } from "@/lib/score/dialCodes";

export const COUNTRY_NAMES = DIAL_COUNTRIES.map((country) => country.name);

const COUNTRY_ALIASES: Record<string, string> = {
  uk: "United Kingdom",
  "great britain": "United Kingdom",
  britain: "United Kingdom",
  england: "United Kingdom",
  scotland: "United Kingdom",
  wales: "United Kingdom",
  "northern ireland": "United Kingdom",
  usa: "United States",
  us: "United States",
  america: "United States",
  uae: "United Arab Emirates",
  holland: "Netherlands",
  "the netherlands": "Netherlands",
  turkey: "Türkiye",
  "czech republic": "Czechia",
  "south korea": "South Korea",
  "north korea": "North Korea",
};

const SEARCH_ALIASES: Record<string, string[]> = {
  "United Kingdom": ["uk", "britain", "england", "scotland", "wales"],
  "United States": ["usa", "us", "america"],
  "United Arab Emirates": ["uae"],
  Netherlands: ["holland"],
  Türkiye: ["turkey"],
  Czechia: ["czech republic"],
};

export function resolveCountry(value: string): string | null {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  const needle = trimmed.toLowerCase();
  const exact = COUNTRY_NAMES.find((name) => name.toLowerCase() === needle);
  if (exact) return exact;
  return COUNTRY_ALIASES[needle] ?? null;
}

export function countrySuggestions(query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return COUNTRY_NAMES;
  return COUNTRY_NAMES.filter((name) => {
    if (name.toLowerCase().includes(needle)) return true;
    return (SEARCH_ALIASES[name] ?? []).some((alias) => alias.includes(needle) || needle.includes(alias));
  });
}

export function citySuggestions(country: string, query: string, catalog: Record<string, string[]>): string[] {
  const list = catalog[country] ?? [];
  const needle = query.trim().toLowerCase();
  const source = needle ? list.filter((city) => city.toLowerCase().includes(needle)) : list;
  return source.slice(0, 40);
}
