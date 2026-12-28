import "server-only";

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export type BlogPostMeta = {
  slug: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  description: string;
  readingTimeMinutes: number;
};

export type BlogPost = BlogPostMeta & {
  content: string;
};

const BLOG_DIR = path.join(process.cwd(), "content/blog");
const WORDS_PER_MINUTE = 220;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function parseScalar(raw: string): string {
  const value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

export function parseFrontmatter(source: string): { data: Record<string, string>; content: string } {
  const match = FRONTMATTER.exec(source);
  if (!match) {
    throw new Error("Markdown post is missing YAML frontmatter.");
  }

  const data: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colon = trimmed.indexOf(":");
    if (colon === -1) {
      throw new Error(`Invalid frontmatter line: ${trimmed}`);
    }
    const key = trimmed.slice(0, colon).trim();
    data[key] = parseScalar(trimmed.slice(colon + 1));
  }

  return { data, content: match[2].trim() };
}

export function readingTimeMinutes(markdown: string): number {
  const words = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`[\]()!-]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function formatBlogDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function required(data: Record<string, string>, key: string, slug: string): string {
  const value = data[key]?.trim();
  if (!value) throw new Error(`Post "${slug}" is missing frontmatter field "${key}".`);
  return value;
}

function readPostFile(filename: string): BlogPost {
  const slug = filename.replace(/\.md$/, "");
  const source = readFileSync(path.join(BLOG_DIR, filename), "utf8");
  const { data, content } = parseFrontmatter(source);
  const title = required(data, "title", slug);
  const date = required(data, "date", slug);
  const category = required(data, "category", slug);
  const excerpt = required(data, "excerpt", slug);
  const description = data.description?.trim() || excerpt;

  return {
    slug,
    title,
    date,
    category,
    excerpt,
    description,
    readingTimeMinutes: readingTimeMinutes(content),
    content,
  };
}

export function getAllPosts(): BlogPost[] {
  const files = readdirSync(BLOG_DIR).filter((file) => file.endsWith(".md"));
  return files
    .map(readPostFile)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title.localeCompare(b.title)));
}

export function getPostSlugs(): string[] {
  return getAllPosts().map((post) => post.slug);
}

export function getPostBySlug(slug: string): BlogPost | undefined {
  return getAllPosts().find((post) => post.slug === slug);
}

export function getPostMeta(post: BlogPost): BlogPostMeta {
  return {
    slug: post.slug,
    title: post.title,
    date: post.date,
    category: post.category,
    excerpt: post.excerpt,
    description: post.description,
    readingTimeMinutes: post.readingTimeMinutes,
  };
}
