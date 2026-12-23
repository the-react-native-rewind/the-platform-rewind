"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { captureEvent, initPostHog, isPostHogConfigured } from "@/lib/analytics";
import { analyticsScriptAllowed } from "@/lib/subscribe/unsubscribe-handoff";

function PostHogPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!isPostHogConfigured()) return;
    initPostHog();
    if (!pathname) return;

    let url = window.origin + pathname;
    const search = searchParams.toString();
    // Unsubscribe URLs may carry an address or token: never send their query.
    if (search && analyticsScriptAllowed(pathname)) url += `?${search}`;
    captureEvent("$pageview", { $current_url: url });
  }, [pathname, searchParams]);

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
