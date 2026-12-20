import type { Q5Id } from "./questions";

export type FirstWin = {
  id: Q5Id;
  title: string;
  example: string;
  steps: [string, string, string];
};

export const FIRST_WINS: Record<Q5Id, FirstWin> = {
  booking: {
    id: "booking",
    title: "A website that books the work for you",
    example:
      "Someone finds you, taps your site, and a helper answers the usual questions, offers open times, and books them in — even after you close.",
    steps: [
      "Put a simple booking helper on your website.",
      "Let it answer the same questions you get in DMs every day.",
      "Send new bookings straight to your calendar.",
    ],
  },
  admin: {
    id: "admin",
    title: "An inbox helper that clears the busywork",
    example:
      "Emails, invoices, and scheduling get sorted, drafted, and filed, so you are not stuck doing admin late at night.",
    steps: [
      "Connect the inbox and tools you already use.",
      "Let the helper draft replies and chase unpaid invoices.",
      "You approve what matters. The rest gets done.",
    ],
  },
  pipeline: {
    id: "pipeline",
    title: "One path from first hello to finished job",
    example:
      "A new lead, the follow-up email, the invoice, and the handoff move together, instead of living in five different apps.",
    steps: [
      "Write down the steps a customer takes with you today.",
      "Connect those tools so nothing has to be copied by hand.",
      "Get a ping only when a person needs you.",
    ],
  },
  marketing: {
    id: "marketing",
    title: "A content helper that keeps you visible",
    example:
      "Last week's jobs become posts, emails, and follow-ups on a steady rhythm, so leads keep coming when you are busy doing the work.",
    steps: [
      "Collect the photos, notes, and wins you already have.",
      "Turn them into posts and emails on a simple weekly plan.",
      "Follow up with people who showed interest.",
    ],
  },
};

export function firstWinFor(priority: Q5Id): FirstWin {
  return FIRST_WINS[priority];
}
