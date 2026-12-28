import type { Metadata } from "next";
import Link from "next/link";
import { formatBlogDate, getAllPosts, getPostMeta } from "@/lib/blog";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes from The Platform Rewind on coding agents, React Native, and AI readiness for real businesses.",
  openGraph: {
    title: "Blog · The Platform Rewind",
    description: "Notes from The Platform Rewind on coding agents, React Native, and AI readiness for real businesses.",
    url: "/blog",
    type: "website",
  },
};

export default function BlogIndexPage() {
  const posts = getAllPosts().map(getPostMeta);

  return (
    <main className="blog-index">
      <p className="blog-kicker">The Platform Rewind</p>
      <h1>Blog</h1>
      <p className="blog-lede">
        Short notes on building with coding agents, shipping React Native, and getting a real business ready for AI.
      </p>
      <ol className="blog-list">
        {posts.map((post) => (
          <li key={post.slug}>
            <article>
              <p className="blog-meta">
                <span>{post.category}</span>
                <span>{formatBlogDate(post.date)}</span>
                <span>{post.readingTimeMinutes} min read</span>
              </p>
              <h2>
                <Link href={`/blog/${post.slug}`}>{post.title}</Link>
              </h2>
              <p>{post.excerpt}</p>
            </article>
          </li>
        ))}
      </ol>
    </main>
  );
}
