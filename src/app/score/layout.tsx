import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Instrument_Serif, Outfit } from "next/font/google";
import "../lead-form.css";
import "./score.css";

const serif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-lead-serif",
  display: "swap",
});

const sans = Outfit({
  subsets: ["latin"],
  variable: "--font-lead-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI Readiness Score",
  description: "6 questions. 90 seconds. Get your AI Readiness Score out of 100.",
};

export default function ScoreLayout({ children }: { children: ReactNode }) {
  return <div className={`${serif.variable} ${sans.variable} lead-app`}>{children}</div>;
}
