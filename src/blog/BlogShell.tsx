import type { ReactNode } from "react";
import Link from "next/link";
import { HallwayBackdrop } from "./HallwayBackdrop";

export function BlogShell({ children }: { children: ReactNode }) {
  return (
    <div className="blog-app">
      <HallwayBackdrop />
      <div className="blog-veil" aria-hidden="true" />
      <div className="blog-stage">
        <header className="blog-top">
          <Link href="/" className="blog-brand">
            The Platform Rewind
          </Link>
          <nav className="blog-nav" aria-label="Blog">
            <Link href="/blog">Blog</Link>
            <Link href="/">The room</Link>
          </nav>
        </header>
        <div className="blog-surface">{children}</div>
        <footer className="blog-foot">
          <p>Notes from the room. The React Native Rewind and The Agentic Rewind, written down.</p>
        </footer>
      </div>
    </div>
  );
}
