import Link from "next/link";
import type { ReactNode } from "react";

/** A plain green-screen page for the confirmation steps. No game, no script. */
export function TerminalPage({ title, children, back = true }: { title: string; children: ReactNode; back?: boolean }) {
  return (
    <main className="plain-term">
      <div className="plain-term-inner">
        <p className="plain-term-brand">The Platform Rewind · Mothership relay</p>
        <h1>{title}</h1>
        {children}
        {back && (
          <p>
            <Link href="/">Back to the room</Link>
          </p>
        )}
        <p>
          <Link href="/privacy" className="site-privacy">
            Privacy
          </Link>
        </p>
      </div>
    </main>
  );
}
