import "server-only";
import { createNotionPage, notionConfig, type NotionWriteResult } from "@/lib/notion/client";
import {
  emailProperty,
  notionUrl,
  numberProperty,
  phoneProperty,
  putOptional,
  richTextProperty,
  selectProperty,
  titleProperty,
  urlProperty,
  type NotionProperties,
} from "@/lib/notion/properties";
import { labelFor, type Q1Id, type Q5Id, type ScoreValue } from "./questions";
import type { ScoreResult } from "./result";
import type { ScoreSubmission } from "./validate";

const BUSINESS_TYPES: Record<Q1Id, string> = {
  shop: "Shop/clinic/gym/hospitality",
  trades: "Trades or home services",
  agency: "Agency/studio/freelance",
  online: "Online shop or software",
  other: "Something else",
};

const URGENCY: Record<ScoreValue, string> = {
  1: "Just curious",
  2: "3–6 months",
  3: "1–3 months",
  4: "Ready now",
};

const PRIORITY: Record<Q5Id, string> = {
  booking: "Booking",
  admin: "Admin",
  pipeline: "Pipeline",
  marketing: "Marketing",
};

export function scoreLeadProperties(submission: ScoreSubmission, result: ScoreResult): NotionProperties {
  const properties: NotionProperties = {
    Name: titleProperty(submission.firstName),
    Email: emailProperty(submission.email),
    Phone: phoneProperty(submission.phone),
    "Business type": selectProperty(BUSINESS_TYPES[submission.answers.q1]),
    Score: numberProperty(result.score),
    Band: selectProperty(result.band.name),
    Urgency: selectProperty(URGENCY[submission.answers.q6]),
    Priority: selectProperty(PRIORITY[submission.answers.q5]),
    Q2: richTextProperty(labelFor("q2", submission.answers.q2)),
    Q3: richTextProperty(labelFor("q3", submission.answers.q3)),
    Q4: richTextProperty(labelFor("q4", submission.answers.q4)),
    Status: selectProperty("New"),
  };

  const website = notionUrl(submission.website);
  if (website) properties.Website = urlProperty(website);
  putOptional(properties, "Instagram", submission.instagram, richTextProperty);
  putOptional(properties, "Business type note", submission.answers.q1Other, richTextProperty);
  putOptional(properties, "UTM source", submission.utm.utm_source, richTextProperty);
  putOptional(properties, "UTM medium", submission.utm.utm_medium, richTextProperty);
  putOptional(properties, "UTM campaign", submission.utm.utm_campaign, richTextProperty);
  putOptional(properties, "UTM content", submission.utm.utm_content, richTextProperty);
  return properties;
}

export async function saveScoreLead(
  submission: ScoreSubmission,
  result: ScoreResult,
  env: NodeJS.ProcessEnv = process.env,
): Promise<NotionWriteResult> {
  const config = notionConfig(env, "NOTION_SCORE_LEADS_DB_ID");
  if (!config) {
    console.info("[platform-rewind] Notion score lead skipped: Notion env is not set");
    return "skipped";
  }

  return createNotionPage({
    token: config.token,
    databaseId: config.databaseId,
    properties: scoreLeadProperties(submission, result),
    label: "score lead",
  });
}
