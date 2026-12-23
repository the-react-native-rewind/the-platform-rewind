import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import {
  UNSUBSCRIBE_HANDOFF_COOKIE,
  analyticsScriptAllowed,
  readUnsubscribeHandoff,
  splitUnsubscribeQuery,
} from "./unsubscribe-handoff";

const LINK = "https://example.test/unsubscribe?n=arw&e=reader%40example.com&t=tok.abc&s=website";

describe("unsubscribe handoff", () => {
  it("moves n/e/t/s into a cookie and keeps other params", () => {
    const split = splitUnsubscribeQuery(new URL(LINK + "&preview=confirm").searchParams);
    expect(split?.rest).toBe("?preview=confirm");
    expect(readUnsubscribeHandoff(split?.cookie)).toEqual({ n: "arw", e: "reader@example.com", t: "tok.abc", s: "website" });
  });

  it("leaves a clean URL alone", () => {
    expect(splitUnsubscribeQuery(new URLSearchParams("n=rnr"))).toBeNull();
    expect(readUnsubscribeHandoff(undefined)).toEqual({});
  });

  it("proxy 303s an email link to a clean /unsubscribe with an HttpOnly cookie", () => {
    const response = proxy(new NextRequest(LINK));
    expect(response.status).toBe(303);
    const location = response.headers.get("location") ?? "";
    expect(location).toBe("https://example.test/unsubscribe");
    expect(location).not.toContain("reader");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${UNSUBSCRIBE_HANDOFF_COOKIE}=`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Path=\/unsubscribe/i);
    const value = decodeURIComponent(cookie.split(";")[0].split("=").slice(1).join("="));
    expect(readUnsubscribeHandoff(value)).toMatchObject({ e: "reader@example.com", t: "tok.abc" });
  });

  it("proxy passes a clean /unsubscribe through", () => {
    const response = proxy(new NextRequest("https://example.test/unsubscribe"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("keeps t.js off the unsubscribe screens only", () => {
    expect(analyticsScriptAllowed("/unsubscribe")).toBe(false);
    expect(analyticsScriptAllowed("/unsubscribe/anything")).toBe(false);
    expect(analyticsScriptAllowed("/")).toBe(true);
    expect(analyticsScriptAllowed("/join")).toBe(true);
    expect(analyticsScriptAllowed(null)).toBe(true);
  });
});
