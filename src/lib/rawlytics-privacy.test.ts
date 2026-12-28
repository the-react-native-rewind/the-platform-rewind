import { describe, expect, it } from "vitest";
import { sanitizeRawlyticsProps } from "@/lib/rawlytics-privacy";

describe("sanitizeRawlyticsProps", () => {
  it("keeps hashed ids and funnel fields", () => {
    expect(
      sanitizeRawlyticsProps({
        visitor_id: "prw_deadbeef",
        dedupe_key: "join_completed:prw_deadbeef",
        step: "name",
        newsletter: "agentic",
      }),
    ).toEqual({
      visitor_id: "prw_deadbeef",
      dedupe_key: "join_completed:prw_deadbeef",
      step: "name",
      newsletter: "agentic",
    });
  });

  it("drops PII, free text, and raw tokens", () => {
    expect(
      sanitizeRawlyticsProps({
        email: "ada@example.com",
        name: "Ada",
        phone: "+1 415 555 0100",
        token: "raw-token",
        comment: "too many emails",
        $current_url: "https://theplatformrewind.com/unsubscribe?e=ada%40example.com&t=raw-token",
      }),
    ).toEqual({
      $current_url: "https://theplatformrewind.com/unsubscribe",
    });
  });
});
