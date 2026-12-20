import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fsMocks = vi.hoisted(() => {
  const erofs = () => Promise.reject(Object.assign(new Error("EROFS: read-only file system, mkdir '/var/task/.data'"), { code: "EROFS" }));
  return { mkdir: vi.fn(erofs), appendFile: vi.fn(erofs), writeFile: vi.fn(erofs) };
});
vi.mock("node:fs/promises", () => ({ ...fsMocks, default: fsMocks }));
vi.mock("fs/promises", () => ({ ...fsMocks, default: fsMocks }));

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
  return new Request("https://theplatformrewind.com/api/group", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${ip}` },
    body: JSON.stringify(body),
  });
}

describe("POST /api/group", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("CONFIRM_FROM", "Test <test@example.com>");
    vi.stubEnv("GROUP_NOTIFY_TO", "");
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("emails Fran and Luke and returns ok, even on a read-only filesystem", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "x" }), { status: 200 }));
    const { POST } = await import("./route");
    const res = await POST(post(valid));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.resend.com/emails");
    const sent = JSON.parse(String((init as RequestInit).body));
    expect(sent.to).toEqual(["luke@thereactnativerewind.com", "fran@thereactnativerewind.com"]);
    expect(fsMocks.mkdir).not.toHaveBeenCalled();
    expect(fsMocks.appendFile).not.toHaveBeenCalled();
  });

  it("returns an error, not ok, when Resend fails", async () => {
    fetchMock.mockResolvedValue(new Response("upstream-secret-detail", { status: 500 }));
    const { POST } = await import("./route");
    const res = await POST(post(valid));
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ ok: false });
    expect(text).not.toContain("upstream-secret-detail");
  });

  it("returns an error when the fetch throws", async () => {
    fetchMock.mockRejectedValue(new Error("network"));
    const { POST } = await import("./route");
    const res = await POST(post(valid));
    expect(res.status).toBe(502);
  });

  it("returns 503 when mail is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { POST } = await import("./route");
    const res = await POST(post(valid));
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when CONFIRM_FROM is empty", async () => {
    vi.stubEnv("CONFIRM_FROM", "");
    const { POST } = await import("./route");
    const res = await POST(post(valid));
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
