import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Permanent_Marker, Silkscreen, VT323 } from "next/font/google";
import { PostHogProvider } from "@/components/PostHogProvider";
import { RawlyticsScript } from "@/components/RawlyticsScript";
import "./globals.css";

const terminal = VT323({ weight: "400", subsets: ["latin"], variable: "--font-terminal", display: "swap" });
const marker = Permanent_Marker({ weight: "400", subsets: ["latin"], variable: "--font-marker", display: "swap" });
const pixel = Silkscreen({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-pixel", display: "swap" });

const description =
  "A small room, a quantum rig, and a mothership on the other end of the line. Tune in to The React Native Rewind and The Agentic Rewind.";

export const metadata: Metadata = {
  metadataBase: new URL("https://platformrewind.com"),
  title: { default: "The Platform Rewind", template: "%s · The Platform Rewind" },
  description,
  openGraph: { title: "The Platform Rewind", description, url: "https://platformrewind.com", siteName: "The Platform Rewind", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#05070a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const instant = false;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${terminal.variable} ${pixel.variable} ${marker.variable}`}>
      <head>
        <link rel="preconnect" href="https://t.theplatformrewind.com" />
        {/* Parser-inserted so t.js can read document.currentScript. */}
        <RawlyticsScript />
      </head>
      <body>
        <PostHogProvider>{children}</PostHogProvider>
      </body>
    </html>
  );
}
