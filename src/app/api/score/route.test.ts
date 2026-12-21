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

  function stubFetch(notionStatus: number, resend: number | "throw" = 200) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      if (String(url).startsWith("https://api.resend.com")) {
        if (resend === "throw") throw new Error("resend down");
        return new Response(JSON.stringify({ message: "upstream-resend-detail" }), { status: resend });
      }
      if (String(url).includes("/databases/")) {
        return new Response(JSON.stringify({ data_sources: [{ id: "source-score" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ message: "upstream-notion-detail" }), { status: notionStatus });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const resendCalls = (m: ReturnType<typeof stubFetch>) =>
    m.mock.calls.filter(([url]) => String(url).startsWith("https://api.resend.com"));

  function withNotionAndMail() {
    vi.stubEnv("NOTION_API_KEY", "secret-token");
    vi.stubEnv("NOTION_SCORE_LEADS_DB_ID", "db-score");
    vi.stubEnv("RESEND_API_KEY", "re-test");
    vi.stubEnv("CONFIRM_FROM", "Test <test@example.com>");
    vi.stubEnv("GROUP_NOTIFY_TO", "");
    vi.spyOn(console, "info").mockImplementation(() => {});
    return vi.spyOn(console, "error").mockImplementation(() => {});
  }

  it("reports saved and sends no alert when Notion saves the lead", async () => {
    withNotionAndMail();
    const fetchMock = stubFetch(200);
    const response = await post(valid);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, saved: true });
    expect(resendCalls(fetchMock)).toHaveLength(0);
  });

  it("still returns the score, reports saved false and alerts Luke and Fran when Notion fails", async () => {
    const error = withNotionAndMail();
    const fetchMock = stubFetch(500);
    const response = await post(valid);
    const text = await response.text();
    const body = JSON.parse(text);
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, saved: false });
    expect(body.result.score).toBe(20);
    expect(text).not.toContain("upstream-notion-detail");
    expect(error).toHaveBeenCalled();
    const alerts = resendCalls(fetchMock);
    expect(alerts).toHaveLength(1);
    const sent = JSON.parse(String(alerts[0]?.[1]?.body));
    expect(sent.to).toEqual(["luke@thereactnativerewind.com", "fran@thereactnativerewind.com"]);
    expect(sent.reply_to).toBe("ada@example.com");
    expect(sent.text).toContain("ada@example.com");
    expect(sent.subject).not.toMatch(/\s{2,}|\n/);
  });

  it("alerts and reports saved false when Notion is not configured", async () => {
    withNotionAndMail();
    vi.stubEnv("NOTION_API_KEY", "");
    const fetchMock = stubFetch(200);
    const body = await (await post(valid)).json();
    expect(body).toMatchObject({ ok: true, saved: false });
    expect(resendCalls(fetchMock)).toHaveLength(1);
  });

  it("still returns the score when the fallback alert also fails", async () => {
    const error = withNotionAndMail();
    for (const resend of [500, "throw"] as const) {
      stubFetch(500, resend);
      const response = await post(valid);
      const text = await response.text();
      expect(response.status).toBe(200);
      expect(JSON.parse(text)).toMatchObject({ ok: true, saved: false });
      expect(text).not.toContain("upstream-resend-detail");
    }
    expect(error.mock.calls.some(([line]) => String(line).includes("fallback alert failed"))).toBe(true);
  });
});
