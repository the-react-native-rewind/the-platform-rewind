# Cloudflare Workers

This branch runs The Platform Rewind on Cloudflare Workers through `@opennextjs/cloudflare`. Vercel stays live until cutover. Do not add DNS records, Worker routes, or custom domains from this branch.

Worker name: `the-platform-rewind`  
Account: `d60e47f7f22eddc62fe565b3aa18d252`  
workers.dev host (after deploy): `the-platform-rewind.rewind-stack.workers.dev`

## Workers Builds settings

| Setting | Value |
| --- | --- |
| Build command | `npm run cf:build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Preview command | `npm run cf:deploy:preview` |
| Root directory | `/` |
| Node.js | 24 |

`cf:build` already runs `next build`. Do not also set the Workers Builds build command to `npm run build` and the deploy command to `npm run cf:deploy`, or the app builds twice.

`cf:build` sets `CF_NEXT_BUILD=1`, which turns off Cache Components for the Worker build. Released OpenNext 1.21.2 still hangs Cache Components requests on workerd. Vercel's `npm run build` keeps Cache Components on.

Build-time environment variable names (Workers Builds → Build variables):

- `NEXT_PUBLIC_POSTHOG_KEY`
- `NEXT_PUBLIC_POSTHOG_HOST`
- `NEXT_PUBLIC_BOOKING_URL`
- `NEXT_PUBLIC_SITE_ID` (optional; defaults to `prw`)
- `SITE_URL` (`https://theplatformrewind.com`)

Runtime secrets and vars (Worker → Settings → Variables and Secrets). `keep_vars` is on, so dashboard values survive deploys:

- `CONFIRM_FROM`
- `CONFIRM_SECRET`
- `LEAD_NOTIFY_EMAIL`
- `NEXT_PUBLIC_BOOKING_URL`
- `NEXT_PUBLIC_POSTHOG_HOST`
- `NEXT_PUBLIC_POSTHOG_KEY`
- `NOTION_API_KEY`
- `NOTION_SCORE_LEADS_DB_ID`
- `NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID`
- `NOTION_WHATSAPP_APPS_DB_ID`
- `RAWLYTICS_WEBHOOK_SECRET`
- `RESEND_AGENTIC_SEGMENT_ID`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `RESEND_REACT_NATIVE_SEGMENT_ID`
- `REWIND_LINK_SECRET`
- `SITE_URL`
- `UNSUBSCRIBE_TOKEN_SECRET` (sensitive on Vercel; copy the existing value)
- `REWIND_ACCESS_SECRET` (if it is set on Vercel)
- `DEPLOY_ENV` is already `production` in `wrangler.jsonc` and `preview` in the `previews` block

Optional runtime vars: `MAILERLITE_API_KEY`, `MAILERLITE_GROUP_ID`, `MAILERLITE_STATUS`, `AI_GATEWAY_API_KEY`, `AI_GATEWAY_MODEL`, `WORKERS_AI_MODEL`, `MOTHERSHIP_DAILY_MODEL_CAP`, `UNSUBSCRIBE_FROM`, `RESEND_REACT_NATIVE_TOPIC_ID`, `RESEND_AGENTIC_TOPIC_ID`.

Preview secrets: `npx wrangler preview base-config secret put <NAME>` for each runtime secret. Preview uses `the-platform-rewind-cache-preview`.

## Manual deploy

From a clean checkout, with `CLOUDFLARE_API_TOKEN` and the build-time vars in the environment:

```bash
npm ci
npm run cf:build
npm run cf:deploy
```

Review link after the first production deploy of this Worker (workers.dev only, no custom domain):

`https://the-platform-rewind.rewind-stack.workers.dev`

Branch preview:

```bash
npm ci
npm run cf:deploy:preview
```

Local Worker:

```bash
npm run cf:build
npm run cf:preview
```

`cf:preview` defaults to `wrangler dev --local` so it runs without a Cloudflare token. Workers AI and Cloudflare Images are unavailable in that mode; the Mothership uses the scripted fallback. Pass `-- --remote` when `CLOUDFLARE_API_TOKEN` is set and you want those bindings.

Dry-run the bundle:

```bash
npx wrangler deploy --dry-run
```

## Cache

R2 incremental cache:

- production bucket: `the-platform-rewind-cache`
- preview bucket: `the-platform-rewind-cache-preview`

`opennextjs-cloudflare deploy` populates the production bucket. `cf:deploy:preview` populates the preview bucket, then runs `wrangler preview`. Time-based revalidation uses the Durable Object queue. Tag revalidation uses the sharded Durable Object tag cache. D1 is not used.

## Chat

On Vercel the Mothership still calls Vercel AI Gateway (OIDC, or `AI_GATEWAY_API_KEY`). On Cloudflare it uses the Workers AI binding and `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. No new API key is required. If Workers AI fails, the route tries AI Gateway when a key is present, then the scripted fallback.

## Cutover notes

1. Keep Vercel live until the owner approves the workers.dev review.
2. Copy every runtime secret above onto the Worker, including `UNSUBSCRIBE_TOKEN_SECRET`. Regenerating that secret breaks unsubscribe links already in the wild.
3. Point `theplatformrewind.com` at the Worker only after approval. This branch does not change DNS.
4. After the custom domain is attached, `www.theplatformrewind.com` 308-redirects to the apex in the Worker. workers.dev stays `noindex`.
5. Recreate the Vercel WAF rate limits as Cloudflare rate limiting or WAF rules on `POST /api/subscribe` and `POST /api/mothership`. The in-memory limits are still per isolate.
6. Sister-site `#rw=` links keep using `REWIND_LINK_SECRET`. No OAuth callbacks are tied to this site.
7. Rawlytics posts to `https://t.theplatformrewind.com/webhook` from this app; that inbound URL does not change with the host move.
8. Canonical and OG URLs in the app still use `https://platformrewind.com`, matching the current live HTML. Change those only as a separate content decision.
