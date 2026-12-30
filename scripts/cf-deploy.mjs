#!/usr/bin/env node
/**
 * Non-interactive production deploy: OpenNext build (unless --skip-build),
 * populate the production R2 cache, then wrangler deploy.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const skipBuild = process.argv.includes("--skip-build");
const missingBuild = !existsSync(".open-next/worker.js");

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.env.CLOUDFLARE_API_TOKEN && process.env.WORKERS_CI !== "1") {
  console.error("CLOUDFLARE_API_TOKEN is required for cf:deploy.");
  process.exit(1);
}

if (!skipBuild || missingBuild) run("npx", ["opennextjs-cloudflare", "build"]);
run("npx", ["opennextjs-cloudflare", "deploy"]);
