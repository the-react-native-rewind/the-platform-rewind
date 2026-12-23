import "server-only";
import { providerRequest, readProviderMessage } from "@/lib/subscribe/http";
import type { NotionProperties } from "./properties";

const NOTION_VERSION = "2025-09-03";
const dataSourceIds = new Map<string, string>();

export type NotionWriteResult = "saved" | "skipped" | "failed";

function notionHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "Notion-Version": NOTION_VERSION,
  };
}

async function notionRequest(token: string, path: string, init: RequestInit = {}) {
  return providerRequest(`https://api.notion.com/v1/${path}`, {
    ...init,
    headers: {
      ...notionHeaders(token),
      ...(init.headers ?? {}),
    },
  });
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function resolveDataSourceId(token: string, databaseId: string): Promise<string | null> {
  const cached = dataSourceIds.get(databaseId);
  if (cached) return cached;

  const database = await notionRequest(token, `databases/${databaseId}`, { method: "GET" });
  if (database.status >= 200 && database.status < 300) {
    const body = parseJson(database.text);
    const sources = Array.isArray(body?.data_sources) ? body.data_sources : [];
    const first = sources[0];
    const id = first && typeof first === "object" ? (first as Record<string, unknown>).id : null;
    if (typeof id === "string" && id) {
      dataSourceIds.set(databaseId, id);
      return id;
    }
  }

  const source = await notionRequest(token, `data_sources/${databaseId}`, { method: "GET" });
  if (source.status >= 200 && source.status < 300) {
    dataSourceIds.set(databaseId, databaseId);
    return databaseId;
  }

  console.error("[platform-rewind] Notion database lookup failed", {
    databaseId,
    status: database.status,
    message: readProviderMessage(database.text, "Could not read the Notion database."),
  });
  return null;
}

export async function createNotionPage(options: {
  token: string;
  databaseId: string;
  properties: NotionProperties;
  label: string;
}): Promise<NotionWriteResult> {
  try {
    const dataSourceId = await resolveDataSourceId(options.token, options.databaseId);
    if (!dataSourceId) return "failed";

    const created = await notionRequest(options.token, "pages", {
      method: "POST",
      body: JSON.stringify({
        parent: { type: "data_source_id", data_source_id: dataSourceId },
        properties: options.properties,
      }),
    });

    if (created.status >= 200 && created.status < 300) return "saved";

    console.error(`[platform-rewind] Notion ${options.label} write failed`, {
      status: created.status,
      message: readProviderMessage(created.text, "Notion rejected the page."),
    });
    return "failed";
  } catch (error) {
    console.error(`[platform-rewind] Notion ${options.label} write failed`, {
      message: error instanceof Error ? error.message : "Could not reach Notion.",
    });
    return "failed";
  }
}

export function notionConfig(
  env: NodeJS.ProcessEnv,
  databaseKey: "NOTION_SCORE_LEADS_DB_ID" | "NOTION_WHATSAPP_APPS_DB_ID" | "NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID",
): { token: string; databaseId: string } | null {
  const token = env.NOTION_API_KEY?.trim();
  const databaseId = env[databaseKey]?.trim();
  if (!token || !databaseId) return null;
  return { token, databaseId };
}
