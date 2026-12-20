import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

let ipCounter = 0;

function post(body: unknown) {
  ipCounter += 1;
  return POST(
    new Request("http://localhost/api/score", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.1.0.${ipCounter}` },
      body: JSON.stringify(body),
    }),
  );
}

const valid = {
  firstName: "Ada",
  email: "ada@example.com",
  phone: "600111222",
  website: "ada.studio",
  instagram: "@ada",
  answers: { q1: "shop", q1Other: "", q2: 1, q3: 1, q4: 2, q5: "booking", q6: 3, turnover: "150-500k" },
  utm: { utm_source: "instagram", utm_medium: "reel", utm_campaign: "score", utm_content: "a" },
};

describe("POST /api/score", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_BOOKING_URL", "");
    vi.stubEnv("NOTION_API_KEY", "");
    vi.stubEnv("NOTION_SCORE_LEADS_DB_ID", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns a server-side score", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const response = await post(valid);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.result.score).toBe(20);
    expect(body.result.band.name).toBe("Manual Mode");
    expect(body.result.firstWin.id).toBe("booking");
    expect(body.result.bookingUrl).toBe("https://calendar.app.google/cUFhKDbNciVJqxtWA");
  });

  it("rejects incomplete answers", async () => {
    const response = await post({ ...valid, answers: { q1: "shop" } });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ ok: false });
  });

  it("still returns the score when Notion rejects the lead", async () => {
    vi.stubEnv("NOTION_API_KEY", "secret-token");
    vi.stubEnv("NOTION_SCORE_LEADS_DB_ID", "db-score");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/databases/")) {
          return new Response(JSON.stringify({ data_sources: [{ id: "source-score" }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ message: "Notion is unavailable." }), { status: 500 });
      }),
    );

    const response = await post(valid);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.result.score).toBe(20);
  });
});
