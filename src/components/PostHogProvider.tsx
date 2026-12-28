"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { captureEvent, initPostHog, isPostHogConfigured } from "@/lib/analytics";

function PostHogPageView() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (!isPostHogConfigured()) return;
    initPostHog();
    if (!pathname) return;

    // Pathname only: unsubscribe and confirm links carry an email and a token
    // in the query string, and captureEvent also writes to Rawlytics.
    captureEvent("$pageview", { $current_url: window.origin + pathname });
  }, [pathname, search]);

  return null;
}

export function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initPostHog();
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </>
  );
}
