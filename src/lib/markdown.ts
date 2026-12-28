export type MarkdownInline =
  | { type: "text"; value: string }
  | { type: "strong"; children: MarkdownInline[] }
  | { type: "em"; children: MarkdownInline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: MarkdownInline[] };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; children: MarkdownInline[] }
  | { type: "paragraph"; children: MarkdownInline[] }
  | { type: "blockquote"; children: MarkdownInline[] }
  | { type: "list"; ordered: boolean; items: MarkdownInline[][] }
  | { type: "code"; language: string; value: string };

const SAFE_HREF = /^(https?:\/\/|mailto:|\/|#)/i;

export function isSafeHref(href: string): boolean {
  return SAFE_HREF.test(href.trim());
}

function pushText(nodes: MarkdownInline[], value: string) {
  if (!value) return;
  const last = nodes[nodes.length - 1];
  if (last?.type === "text") last.value += value;
  else nodes.push({ type: "text", value });
}

export function parseInline(source: string): MarkdownInline[] {
  const nodes: MarkdownInline[] = [];
  let i = 0;

  while (i < source.length) {
    if (source[i] === "`") {
      const end = source.indexOf("`", i + 1);
      if (end !== -1) {
        nodes.push({ type: "code", value: source.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (source.startsWith("**", i)) {
      const end = source.indexOf("**", i + 2);
      if (end !== -1) {
        nodes.push({ type: "strong", children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if (source[i] === "*" && source[i + 1] !== "*") {
      const end = source.indexOf("*", i + 1);
      if (end !== -1) {
        nodes.push({ type: "em", children: parseInline(source.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    if (source[i] === "[") {
      const close = source.indexOf("]", i + 1);
      if (close !== -1 && source[close + 1] === "(") {
        let depth = 1;
        let hrefEnd = close + 2;
        while (hrefEnd < source.length && depth > 0) {
          if (source[hrefEnd] === "(") depth += 1;
          else if (source[hrefEnd] === ")") depth -= 1;
          if (depth === 0) break;
          hrefEnd += 1;
        }
        if (depth === 0) {
          const href = source.slice(close + 2, hrefEnd).trim();
          const label = source.slice(i + 1, close);
          if (isSafeHref(href)) {
            nodes.push({ type: "link", href, children: parseInline(label) });
          } else {
            pushText(nodes, label);
          }
          i = hrefEnd + 1;
          continue;
        }
      }
    }

    pushText(nodes, source[i] ?? "");
    i += 1;
  }

  return nodes;
}

function isHeading(line: string): { level: 1 | 2 | 3; text: string } | null {
  const match = /^(#{1,3})\s+(.+)$/.exec(line);
  if (!match) return null;
  return { level: match[1].length as 1 | 2 | 3, text: match[2].trim() };
}

function listItem(line: string): { ordered: boolean; text: string } | null {
  const unordered = /^[-*]\s+(.+)$/.exec(line);
  if (unordered) return { ordered: false, text: unordered[1] };
  const ordered = /^\d+\.\s+(.+)$/.exec(line);
  if (ordered) return { ordered: true, text: ordered[1] };
  return null;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").startsWith("```")) {
        body.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, value: body.join("\n") });
      continue;
    }

    const heading = isHeading(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading.level, children: parseInline(heading.text) });
      i += 1;
      continue;
    }

    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith(">")) {
        quote.push((lines[i] ?? "").replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", children: parseInline(quote.join(" ").trim()) });
      continue;
    }

    const firstItem = listItem(line);
    if (firstItem) {
      const items: MarkdownInline[][] = [];
      const ordered = firstItem.ordered;
      while (i < lines.length) {
        const item = listItem(lines[i] ?? "");
        if (!item || item.ordered !== ordered) break;
        items.push(parseInline(item.text));
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      if (
        !current.trim() ||
        current.startsWith("```") ||
        current.startsWith(">") ||
        isHeading(current) ||
        listItem(current)
      ) {
        break;
      }
      paragraph.push(current.trim());
      i += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) });
  }

  return blocks;
}
