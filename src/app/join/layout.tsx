import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Instrument_Serif, Outfit } from "next/font/google";
import "../lead-form.css";
import "./join.css";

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
  title: "You're expected, Cadet!",
  description: "Apply to join the curated WhatsApp community. We review every application by hand.",
};

export default function JoinLayout({ children }: { children: ReactNode }) {
  return <div className={`${serif.variable} ${sans.variable} lead-app`}>{children}</div>;
}
