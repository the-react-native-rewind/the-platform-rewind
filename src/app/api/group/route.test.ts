import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notion = vi.hoisted(() => ({
  saveWhatsAppApplication: vi.fn(async (): Promise<"saved" | "skipped" | "failed"> => "saved"),
}));

const rawlytics = vi.hoisted(() => ({
  sendRawlyticsWebhook: vi.fn(async () => undefined),
}));

vi.mock("@/lib/group/notion", () => notion);
vi.mock("@/lib/rawlytics-server", () => rawlytics);
vi.mock("@/lib/newsletter-confirmed", () => ({
  fallbackDistinctId: () => "prw_hashed",
}));

import { POST } from "./route";

const valid = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Manchester",
  country: "United Kingdom",
  workingOn: "A small app for local clubs, currently in private beta.",
  primaryPlatforms: ["react-native"],
  codingAgents: ["cursor"],
  wants: ["feedback"],
  wantsNote: "",
  bottlenecks: ["marketing"],
  bottleneckNote: "",
  feedback: true,
  hp_field: "",
};

let ipCounter = 0;
function post(body: unknown) {
  ipCounter += 1;
  return POST(
    new Request("http://localhost/api/group", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.2.0.${ipCounter}` },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  notion.saveWhatsAppApplication.mockReset();
  notion.saveWhatsAppApplication.mockResolvedValue("saved");
  rawlytics.sendRawlyticsWebhook.mockReset();
  rawlytics.sendRawlyticsWebhook.mockResolvedValue(undefined);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/group", () => {
  it("records join_completed after a successful application write", async () => {
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledTimes(1);
    expect(rawlytics.sendRawlyticsWebhook).toHaveBeenCalledWith({
      event: "join_completed",
      path: "/join",
      visitor_id: "prw_hashed",
      dedupe_key: "join_completed:prw_hashed",
    });
    expect(JSON.stringify(rawlytics.sendRawlyticsWebhook.mock.calls)).not.toContain("ada@example.com");
  });

  it("does not record a honeypot submission", async () => {
    const response = await post({ ...valid, hp_field: "https://spam.example" });
    expect(await response.json()).toEqual({ ok: true });
    expect(notion.saveWhatsAppApplication).not.toHaveBeenCalled();
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("returns 502 without upstream detail and records nothing when the Notion write fails", async () => {
    notion.saveWhatsAppApplication.mockResolvedValueOnce("failed");
    const response = await post(valid);
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ ok: false, error: "Could not save your application, please try again." });
    expect(text).not.toContain("ada@example.com");
    expect(console.error).toHaveBeenCalled();
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("returns 503, not ok, and records nothing when Notion is not configured", async () => {
    notion.saveWhatsAppApplication.mockResolvedValueOnce("skipped");
    const response = await post(valid);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("rejects an invalid application without saving", async () => {
    const response = await post({ ...valid, email: "nope" });
    expect(response.status).toBe(400);
    expect(notion.saveWhatsAppApplication).not.toHaveBeenCalled();
  });

  it("still answers ok when the Rawlytics webhook throws", async () => {
    rawlytics.sendRawlyticsWebhook.mockRejectedValueOnce(new Error("rawlytics down"));
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
  });
});
