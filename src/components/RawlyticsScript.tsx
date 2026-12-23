"use client";

import { usePathname } from "next/navigation";
import { analyticsScriptAllowed } from "@/lib/subscribe/unsubscribe-handoff";

/** Parser-inserted so t.js can read document.currentScript. Never on /unsubscribe. */
export function RawlyticsScript() {
  const pathname = usePathname();
  if (!analyticsScriptAllowed(pathname)) return null;
  return <script src="https://t.theplatformrewind.com/t.js" defer />;
}
