import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLinkButton } from "@/blog/CopyLinkButton";
import { MarkdownBody } from "@/blog/MarkdownBody";
import { formatBlogDate, getPostBySlug, getPostSlugs } from "@/lib/blog";

type ArticleProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return getPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ArticleProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "Article" };

  return {
    title: post.title,
    description: post.description,
    openGraph: {
      title: post.title,
      description: post.description,
      url: `/blog/${post.slug}`,
      type: "article",
      publishedTime: post.date,
    },
  };
}

export default async function BlogArticlePage({ params }: ArticleProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  return (
    <article className="blog-article">
      <aside className="blog-rail">
        <p className="blog-back">
          <Link href="/blog">Back to the blog</Link>
        </p>
        <p className="blog-kicker">{post.category}</p>
        <h1>{post.title}</h1>
        <p className="blog-meta">
          <span>{formatBlogDate(post.date)}</span>
          <span>{post.readingTimeMinutes} min read</span>
        </p>
        <CopyLinkButton path={`/blog/${post.slug}`} />
      </aside>
      <div className="blog-article-main">
        <p className="blog-dek">{post.excerpt}</p>
        <MarkdownBody source={post.content} />
      </div>
    </article>
  );
}
