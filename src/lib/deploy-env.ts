/**
 * Deploy environment for this site.
 *
 * Cloudflare sets `DEPLOY_ENV` to "production", "preview" or "development".
 * Vercel keeps working through `VERCEL_ENV` when `DEPLOY_ENV` is unset.
 */
export type DeployEnv = "production" | "preview" | "development";

function readDeployEnv(value: string | undefined): DeployEnv | null {
  const trimmed = value?.trim();
  if (trimmed === "production" || trimmed === "preview" || trimmed === "development") {
    return trimmed;
  }
  return null;
}

type EnvLike = Record<string, string | undefined>;

export function deployEnv(env: EnvLike = process.env): DeployEnv {
  return readDeployEnv(env.DEPLOY_ENV) ?? readDeployEnv(env.VERCEL_ENV) ?? "development";
}

export function isProductionDeploy(env: EnvLike = process.env): boolean {
  return deployEnv(env) === "production";
}
