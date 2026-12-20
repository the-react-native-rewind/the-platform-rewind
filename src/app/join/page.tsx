import type { Metadata } from "next";
import { GroupForm } from "./GroupForm";

export const metadata: Metadata = {
  title: "You're expected, Cadet!",
  description: "Apply to join the curated WhatsApp community. We review every application by hand.",
};

export default function JoinPage() {
  return <GroupForm />;
}
