import { describe, expect, it } from "vitest";
import { formatBlogDate, getAllPosts, parseFrontmatter, readingTimeMinutes } from "./blog";
import { parseMarkdown } from "./markdown";

describe("blog frontmatter", () => {
  it("reads YAML scalars and the Markdown body", () => {
    const { data, content } = parseFrontmatter(`---
title: Coding agents in the room
date: 2026-12-18
category: Practice
excerpt: A short note.
---

Hello from the archive.
`);

    expect(data.title).toBe("Coding agents in the room");
    expect(data.date).toBe("2026-12-18");
    expect(content).toBe("Hello from the archive.");
  });

  it("rejects a file without frontmatter", () => {
    expect(() => parseFrontmatter("No fence here.")).toThrow(/frontmatter/);
  });
});

describe("reading time and dates", () => {
  it("never returns less than one minute", () => {
    expect(readingTimeMinutes("Short.")).toBe(1);
  });

  it("formats dates in British English", () => {
    expect(formatBlogDate("2026-12-18")).toBe("18 December 2026");
  });
});

describe("markdown rendering model", () => {
  it("parses headings, lists, quotes, links and code", () => {
    const blocks = parseMarkdown(`## A heading

A paragraph with a [safe link](/score) and \`inline code\`.

> A quoted line.

- One
- Two

1. First
2. Second

\`\`\`ts
const ready = true;
\`\`\`
`);

    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "blockquote",
      "list",
      "list",
      "code",
    ]);
    expect(blocks[4]).toMatchObject({ type: "list", ordered: true });
    expect(blocks[5]).toMatchObject({ type: "code", language: "ts", value: "const ready = true;" });
  });

  it("drops unsafe link targets", () => {
    const blocks = parseMarkdown("See [bad](javascript:alert(1)).");
    expect(blocks[0]).toMatchObject({
      type: "paragraph",
      children: [{ type: "text", value: "See bad." }],
    });
  });
});

describe("sample posts on disk", () => {
  it("ships three readable preview articles", () => {
    const posts = getAllPosts();
    expect(posts.length).toBeGreaterThanOrEqual(3);
    expect(posts[0]?.date >= (posts[posts.length - 1]?.date ?? "")).toBe(true);
    for (const post of posts) {
      expect(post.title.length).toBeGreaterThan(8);
      expect(post.content).not.toMatch(/lorem ipsum/i);
    }
  });
});
