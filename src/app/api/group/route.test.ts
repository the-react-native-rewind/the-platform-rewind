import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notion = vi.hoisted(() => ({
  saveWhatsAppApplication: vi.fn(async (): Promise<"saved" | "skipped" | "failed"> => "saved"),
}));

const rawlytics = vi.hoisted(() => ({
  sendRawlyticsWebhook: vi.fn(async () => undefined),
}));

vi.mock("@/lib/group/notion", () => notion);
vi.mock("@/lib/rawlytics-server", () => rawlytics);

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
  vi.stubEnv("CONFIRM_SECRET", "test-confirm-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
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
      visitor_id: expect.stringMatching(/^prw_[0-9a-f]{32}$/),
      dedupe_key: expect.stringMatching(/^join_completed:prw_[0-9a-f]{32}/),
    });
    expect(JSON.stringify(rawlytics.sendRawlyticsWebhook.mock.calls)).not.toContain("ada@example.com");
  });

  it("keys the visitor id with CONFIRM_SECRET, never a plain email hash", async () => {
    const { createHash } = await import("node:crypto");
    await post(valid);
    const id = (rawlytics.sendRawlyticsWebhook.mock.calls[0] as unknown as [{ visitor_id: string }])[0].visitor_id;
    const plain = createHash("sha256").update("ada@example.com").digest("hex");
    expect(id).not.toContain(plain.slice(0, 32));
    vi.stubEnv("CONFIRM_SECRET", "another-secret");
    await post(valid);
    const other = (rawlytics.sendRawlyticsWebhook.mock.calls[1] as unknown as [{ visitor_id: string }])[0].visitor_id;
    expect(other).not.toBe(id);
  });

  it("builds dedupe_key from the same CONFIRM_SECRET-keyed id, never a plain email hash", async () => {
    const { createHash } = await import("node:crypto");
    await post(valid);
    const first = (rawlytics.sendRawlyticsWebhook.mock.calls[0] as unknown as [{ visitor_id: string; dedupe_key: string }])[0];
    expect(first.dedupe_key).toBe("join_completed:" + first.visitor_id);
    const plain = createHash("sha256").update("ada@example.com").digest("hex");
    expect(first.dedupe_key).not.toContain(plain.slice(0, 32));
    vi.stubEnv("CONFIRM_SECRET", "another-secret");
    await post(valid);
    const second = (rawlytics.sendRawlyticsWebhook.mock.calls[1] as unknown as [{ dedupe_key: string }])[0];
    expect(second.dedupe_key).not.toBe(first.dedupe_key);
  });

  it("skips join_completed without CONFIRM_SECRET but still saves the application", async () => {
    vi.stubEnv("CONFIRM_SECRET", "");
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(notion.saveWhatsAppApplication).toHaveBeenCalledTimes(1);
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("does not record a honeypot submission", async () => {
    const response = await post({ ...valid, hp_field: "https://spam.example" });
    expect(await response.json()).toEqual({ ok: true });
    expect(notion.saveWhatsAppApplication).not.toHaveBeenCalled();
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("does not record join_completed when the Notion write fails", async () => {
    notion.saveWhatsAppApplication.mockResolvedValueOnce("failed");
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(rawlytics.sendRawlyticsWebhook).not.toHaveBeenCalled();
  });

  it("still answers ok when the Rawlytics webhook throws", async () => {
    rawlytics.sendRawlyticsWebhook.mockRejectedValueOnce(new Error("rawlytics down"));
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
  });
});
