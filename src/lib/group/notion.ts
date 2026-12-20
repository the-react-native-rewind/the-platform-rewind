import "server-only";
import {
  GROUP_AGENTS,
  GROUP_BOTTLENECKS,
  GROUP_PLATFORMS,
  GROUP_WANTS,
  type GroupApplication,
} from "@/lib/group/apply";
import { createNotionPage, notionConfig, type NotionWriteResult } from "@/lib/notion/client";
import {
  checkboxProperty,
  emailProperty,
  multiSelectProperty,
  putOptional,
  richTextProperty,
  selectProperty,
  titleProperty,
  type NotionProperties,
} from "@/lib/notion/properties";

function labels(list: readonly { id: string; label: string }[], ids: string[]): string[] {
  return ids.map((id) => list.find((item) => item.id === id)?.label ?? id);
}

export function whatsAppApplicationProperties(app: GroupApplication): NotionProperties {
  const properties: NotionProperties = {
    Name: titleProperty(app.name),
    Email: emailProperty(app.email),
    Workplace: richTextProperty(app.workplace),
    Role: richTextProperty(app.role),
    City: richTextProperty(app.city),
    Country: richTextProperty(app.country),
    "Working on": richTextProperty(app.workingOn),
    Platforms: multiSelectProperty(labels(GROUP_PLATFORMS, app.primaryPlatforms)),
    "Coding agents": multiSelectProperty(labels(GROUP_AGENTS, app.codingAgents)),
    Wants: multiSelectProperty(labels(GROUP_WANTS, app.wants)),
    Bottlenecks: multiSelectProperty(labels(GROUP_BOTTLENECKS, app.bottlenecks)),
    "Will show up": checkboxProperty(app.feedback),
    Status: selectProperty("New"),
  };

  putOptional(properties, "Wants note", app.wantsNote, richTextProperty);
  putOptional(properties, "Bottleneck note", app.bottleneckNote, richTextProperty);
  return properties;
}

export async function saveWhatsAppApplication(
  app: GroupApplication,
  env: NodeJS.ProcessEnv = process.env,
): Promise<NotionWriteResult> {
  const config = notionConfig(env, "NOTION_WHATSAPP_APPS_DB_ID");
  if (!config) {
    console.info("[platform-rewind] Notion WhatsApp application skipped: Notion env is not set");
    return "skipped";
  }

  return createNotionPage({
    token: config.token,
    databaseId: config.databaseId,
    properties: whatsAppApplicationProperties(app),
    label: "WhatsApp application",
  });
}
