#!/usr/bin/env node
/**
 * Local OpenNext preview in workerd. Populates the local R2 cache first.
 *
 * Workers AI has no local simulator, so a config that includes the AI binding
 * makes Wrangler open a remote session. Without CLOUDFLARE_API_TOKEN this
 * script previews with a temporary config that omits AI, then runs --local.
 * Pass --remote when a token is available and you want live AI/Images.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

if (!existsSync(".dev.vars") && existsSync(".dev.vars.example")) {
  copyFileSync(".dev.vars.example", ".dev.vars");
}

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, DEPLOY_ENV: process.env.DEPLOY_ENV || "development" },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const extra = process.argv.slice(2);
const wantRemote = extra.includes("--remote");
const forwarded = extra.filter((arg) => arg !== "--remote" && arg !== "--local");

if (wantRemote) {
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    console.error("CLOUDFLARE_API_TOKEN is required for cf:preview --remote.");
    process.exit(1);
  }
  run("npx", ["opennextjs-cloudflare", "preview", "--remote", ...forwarded]);
  process.exit(0);
}

const raw = readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, "");
const config = JSON.parse(raw);
delete config.ai;
if (config.previews) delete config.previews.ai;

const tempConfig = "wrangler.local-preview.json";
writeFileSync(tempConfig, JSON.stringify(config, null, 2));

try {
  run("npx", ["opennextjs-cloudflare", "populateCache", "local", "--config", tempConfig]);
  run("npx", ["wrangler", "dev", "--local", "--config", tempConfig, ...forwarded]);
} finally {
  rmSync(tempConfig, { force: true });
}
