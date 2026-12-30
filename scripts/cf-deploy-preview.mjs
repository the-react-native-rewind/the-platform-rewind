#!/usr/bin/env node
/**
 * Non-interactive branch preview:
 * 1. OpenNext build
 * 2. Populate the preview R2 bucket
 * 3. wrangler preview (Worker Previews)
 *
 * Uses a temporary Wrangler config so populateCache writes
 * the-platform-rewind-cache-preview rather than the production bucket.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.env.CLOUDFLARE_API_TOKEN && process.env.WORKERS_CI !== "1") {
  console.error("CLOUDFLARE_API_TOKEN is required for cf:deploy:preview.");
  process.exit(1);
}

if (!existsSync(".open-next/worker.js") || process.argv.includes("--build")) {
  run("npx", ["opennextjs-cloudflare", "build"]);
}

const raw = readFileSync("wrangler.jsonc", "utf8");
const stripped = raw.replace(/^\s*\/\/.*$/gm, "");
const config = JSON.parse(stripped);
config.vars = { ...(config.vars ?? {}), DEPLOY_ENV: "preview" };
if (Array.isArray(config.r2_buckets) && config.r2_buckets[0]) {
  config.r2_buckets[0].bucket_name = "the-platform-rewind-cache-preview";
}

const tempConfig = "wrangler.preview-populate.json";
writeFileSync(tempConfig, JSON.stringify(config, null, 2));

try {
  run("npx", ["opennextjs-cloudflare", "populateCache", "remote", "--config", tempConfig]);
  const previewArgs = ["wrangler", "preview"];
  if (process.env.WORKERS_CI_BRANCH || process.env.CF_PREVIEW_NAME) {
    previewArgs.push("--name", process.env.CF_PREVIEW_NAME || process.env.WORKERS_CI_BRANCH);
  }
  run("npx", previewArgs, { DEPLOY_ENV: "preview" });
} finally {
  rmSync(tempConfig, { force: true });
}
