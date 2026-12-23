import "server-only";
import { createNotionPage, notionConfig, type NotionWriteResult } from "@/lib/notion/client";
import {
  dateProperty,
  putOptional,
  richTextProperty,
  selectProperty,
  titleProperty,
  type NotionProperties,
} from "@/lib/notion/properties";
import {
  NEWSLETTER_LABEL,
  SOURCE_LABEL,
  type UnsubscribeReason,
  type UnsubscribeSource,
} from "@/lib/subscribe/unsubscribe";
import type { UnsubscribeNewsletter } from "@/lib/subscribe/unsubscribe-copy";

export function unsubscribeFeedbackProperties(input: {
  email: string;
  newsletter: UnsubscribeNewsletter;
  source: UnsubscribeSource;
  reason: UnsubscribeReason;
  comment: string;
  date: string;
}): NotionProperties {
  const properties: NotionProperties = {
    Email: titleProperty(input.email),
    Newsletter: selectProperty(NEWSLETTER_LABEL[input.newsletter]),
    Source: selectProperty(SOURCE_LABEL[input.source]),
    Reason: selectProperty(input.reason),
    Date: dateProperty(input.date),
  };
  putOptional(properties, "Comment", input.comment, richTextProperty);
  return properties;
}

export async function saveUnsubscribeFeedback(
  input: {
    email: string;
    newsletter: UnsubscribeNewsletter;
    source: UnsubscribeSource;
    reason: UnsubscribeReason;
    comment: string;
    date?: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<NotionWriteResult> {
  const config = notionConfig(env, "NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID");
  if (!config) {
    console.info("[platform-rewind] Notion unsubscribe feedback skipped: NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID is not set");
    return "skipped";
  }

  return createNotionPage({
    token: config.token,
    databaseId: config.databaseId,
    properties: unsubscribeFeedbackProperties({
      ...input,
      date: input.date ?? new Date().toISOString(),
    }),
    label: "unsubscribe feedback",
  });
}
