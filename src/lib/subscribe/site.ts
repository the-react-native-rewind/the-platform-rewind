import { isProductionDeploy } from "@/lib/deploy-env";

/**
 * The public origin used in confirmation links. It never comes from the request's Host
 * header, so a forged Host cannot point a confirmation link at another site.
 */
export function siteUrl(): string {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (isProductionDeploy() && production) return `https://${production}`;
  const deployment = process.env.VERCEL_URL?.trim();
  if (deployment) return `https://${deployment}`;
  if (isProductionDeploy()) return "https://theplatformrewind.com";
  return "http://localhost:3000";
}
