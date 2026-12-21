import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notion = vi.hoisted(() => ({ saveWhatsAppApplication: vi.fn() }));
vi.mock("@/lib/group/notion", () => notion);

import { POST } from "./route";

const valid = {
  name: "Ada",
  email: "ada@example.com",
  workplace: "Independent",
  role: "Engineer",
  city: "Berlin",
  country: "Germany",
  workingOn: "A small app",
  primaryPlatforms: ["react-native"],
  codingAgents: ["claude-code", "cursor"],
  wants: ["feedback", "people", "events"],
  wantsNote: "",
  bottlenecks: ["marketing", "feedback"],
  bottleneckNote: "",
  feedback: "yes",
};

let ip = 0;
function post(body: unknown) {
  ip += 1;
  return POST(
    new Request("http://localhost/api/group", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.2.0.${ip}` },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/group", () => {
  beforeEach(() => {
    notion.saveWhatsAppApplication.mockReset();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("returns ok when Notion saved the application", async () => {
    notion.saveWhatsAppApplication.mockResolvedValue("saved");
    const res = await post(valid);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true });
    expect(notion.saveWhatsAppApplication).toHaveBeenCalledTimes(1);
  });

  it("returns 503, not ok, when Notion is not configured", async () => {
    notion.saveWhatsAppApplication.mockResolvedValue("skipped");
    const res = await post(valid);
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ ok: false });
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 502 without leaking upstream detail when Notion fails", async () => {
    notion.saveWhatsAppApplication.mockResolvedValue("failed");
    const res = await post(valid);
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: false, error: "Could not save your application, please try again." });
    expect(text).not.toContain("ada@example.com");
  });

  it("rejects an invalid application without saving", async () => {
    const res = await post({ ...valid, email: "nope" });
    expect(res.status).toBe(400);
    expect(notion.saveWhatsAppApplication).not.toHaveBeenCalled();
  });
});
