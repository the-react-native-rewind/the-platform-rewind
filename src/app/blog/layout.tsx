import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Source_Sans_3 } from "next/font/google";
import { BlogShell } from "@/blog/BlogShell";
import "./blog.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-blog-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes from The Platform Rewind on coding agents, React Native, and AI readiness for real businesses.",
};

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className={sans.variable}>
      <BlogShell>{children}</BlogShell>
    </div>
  );
}
