import { describe, expect, it } from "vitest";
import { deployEnv, isProductionDeploy } from "@/lib/deploy-env";

describe("deployEnv", () => {
  it("prefers DEPLOY_ENV over VERCEL_ENV", () => {
    expect(deployEnv({ DEPLOY_ENV: "preview", VERCEL_ENV: "production" })).toBe("preview");
    expect(isProductionDeploy({ DEPLOY_ENV: "production", VERCEL_ENV: "preview" })).toBe(true);
  });

  it("falls back to VERCEL_ENV so Vercel keeps working", () => {
    expect(deployEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(deployEnv({ VERCEL_ENV: "preview" })).toBe("preview");
    expect(isProductionDeploy({ VERCEL_ENV: "production" })).toBe(true);
    expect(isProductionDeploy({ VERCEL_ENV: "preview" })).toBe(false);
  });

  it("defaults to development when neither is set", () => {
    expect(deployEnv({})).toBe("development");
    expect(isProductionDeploy({})).toBe(false);
  });
});
