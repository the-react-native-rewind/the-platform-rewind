import Link from "next/link";

export default function BlogNotFound() {
  return (
    <main className="blog-index">
      <p className="blog-kicker">The Platform Rewind</p>
      <h1>That article is not in the archive.</h1>
      <p className="blog-lede">The note may have moved, or the link may be incomplete.</p>
      <p>
        <Link href="/blog">Back to the blog</Link>
      </p>
    </main>
  );
}
