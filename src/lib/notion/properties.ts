export type NotionProperties = Record<string, unknown>;

const RICH_TEXT_MAX = 2000;

function clip(value: string): string {
  return value.length <= RICH_TEXT_MAX ? value : value.slice(0, RICH_TEXT_MAX);
}

export function titleProperty(value: string) {
  return { title: [{ text: { content: clip(value) } }] };
}

export function richTextProperty(value: string) {
  return { rich_text: [{ text: { content: clip(value) } }] };
}

export function emailProperty(value: string) {
  return { email: value };
}

export function phoneProperty(value: string) {
  return { phone_number: value };
}

export function urlProperty(value: string) {
  return { url: value };
}

export function selectProperty(value: string) {
  return { select: { name: value } };
}

export function multiSelectProperty(values: string[]) {
  return { multi_select: values.map((name) => ({ name })) };
}

export function numberProperty(value: number) {
  return { number: value };
}

export function checkboxProperty(value: boolean) {
  return { checkbox: value };
}

export function dateProperty(iso: string) {
  return { date: { start: iso } };
}

export function notionUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".")) return null;
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function putOptional(properties: NotionProperties, name: string, value: string, build: (value: string) => unknown) {
  const trimmed = value.trim();
  if (!trimmed) return;
  properties[name] = build(trimmed);
}
