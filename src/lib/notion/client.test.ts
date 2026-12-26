import { afterEach, describe, expect, it, vi } from "vitest";
import { createNotionPage } from "./client";

describe("createNotionPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("resolves the data source, then creates the page", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      if (String(url).includes("/databases/")) {
        return new Response(JSON.stringify({ data_sources: [{ id: "source-1" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: "page-1" }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createNotionPage({
        token: "secret-token",
        databaseId: "db-1",
        properties: { Name: { title: [] } },
        label: "score lead",
      }),
    ).resolves.toBe("saved");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const createCall = fetchMock.mock.calls[1];
    expect(createCall?.[0]).toBe("https://api.notion.com/v1/pages");
    expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({
      parent: { type: "data_source_id", data_source_id: "source-1" },
    });
    expect(createCall?.[1]?.headers).toMatchObject({
      Authorization: "Bearer secret-token",
      "Notion-Version": "2025-09-03",
    });
  });

  it("logs a Notion rejection and returns failed", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/databases/")) {
          return new Response(JSON.stringify({ data_sources: [{ id: "source-1" }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ message: "Website is not a valid URL." }), { status: 400 });
      }),
    );

    await expect(
      createNotionPage({
        token: "secret-token",
        databaseId: "db-2",
        properties: {},
        label: "score lead",
      }),
    ).resolves.toBe("failed");
    expect(error).toHaveBeenCalled();
  });

  it("caps the whole write at the total deadline", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const fetchMock = vi.fn(async (url: string) => {
      now += 11_000;
      if (String(url).includes("/databases/")) {
        return new Response(JSON.stringify({ data_sources: [{ id: "source-9" }] }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      createNotionPage({ token: "t", databaseId: "db-deadline", properties: {}, label: "score lead" }),
    ).resolves.toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
