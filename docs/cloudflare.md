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
- `UNSUBSCRIBE_TOKEN_SECRET` (sensitive on Vercel and not readable; Cloudflare gets a new value)
- `REWIND_ACCESS_SECRET` (if it is set on Vercel)
- `UNSUBSCRIBE_LEGACY_FALLBACK` (set to `1` and leave it on; old emails keep the legacy token)
- `DEPLOY_ENV` is already `production` in `wrangler.jsonc` and `preview` in the `previews` block

Optional runtime vars: `MAILERLITE_API_KEY`, `MAILERLITE_GROUP_ID`, `MAILERLITE_STATUS`, `AI_GATEWAY_API_KEY`, `AI_GATEWAY_MODEL`, `WORKERS_AI_MODEL`, `MOTHERSHIP_DAILY_MODEL_CAP`, `UNSUBSCRIBE_FROM`, `RESEND_REACT_NATIVE_TOPIC_ID`, `RESEND_AGENTIC_TOPIC_ID`.

Preview secrets: `wrangler preview base-config secret bulk` did not reach an existing preview. Use `npx wrangler preview secret bulk --name <preview>` (or `secret put` with the same `--name`) for a preview that already exists. Preview uses `the-platform-rewind-cache-preview`.

Workers Builds sets `WORKERS_CI=1` and supplies its own credentials. `cf:deploy` and `cf:deploy:preview` do not require `CLOUDFLARE_API_TOKEN` in that environment.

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

On Vercel the Mothership still calls Vercel AI Gateway (OIDC, or `AI_GATEWAY_API_KEY`). On Cloudflare it uses the Workers AI binding and `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. No new API key is required. If Workers AI fails, the route tries AI Gateway when a key is present, then the scripted fallback. The route always returns a plain text stream, including when Workers AI answers with SSE bytes.

## Rate limits

Vercel has no custom WAF rules on this project. `/api/subscribe` and `/api/mothership` are limited in the app.

- In memory, per isolate: subscribe 8 / 10 minutes, mothership 20 / 10 minutes.
- On Cloudflare, Workers rate limiting bindings also apply, keyed on the client IP: `SUBSCRIBE_RATE_LIMIT` (namespace `712601`, 8 requests / 60 seconds) and `MOTHERSHIP_RATE_LIMIT` (namespace `712602`, 20 requests / 60 seconds). The binding period can only be 10 or 60 seconds, so the 10-minute window stays in the in-memory limiter. Binding counts are per Cloudflare location and approximate.

## Legacy unsubscribe links

`UNSUBSCRIBE_TOKEN_SECRET` cannot be read back from Vercel, so Cloudflare uses a new value. Already-sent per-contact links keep working only while `UNSUBSCRIBE_LEGACY_FALLBACK=1` and the KV binding `LEGACY_UNSUBSCRIBE_TOKENS` is present. Leave both in place indefinitely. Old emails keep the legacy token even after a contact is later re-stamped with the new secret.

The namespace id `9618bc52decf46b2a6c9b7ab6e12217f` is in `wrangler.jsonc` for production and previews. Fill it with:

- key: SHA-256 hex of the lowercased email
- value: SHA-256 hex of the legacy per-contact token

The fallback runs only after HMAC with the new secret fails, and only for a 43-character base64url token with no dot. Lookup errors fail closed. A missing client IP does not share one lookup bucket. The lookup cap is 300 per 10 minutes per IP. Timed 7-day links signed with the old secret are not in this snapshot and stop working after the secret changes.

This site does not implement RFC 8058 one-click `List-Unsubscribe` POSTs. Email links open `GET /unsubscribe`, which uses the same legacy verifier as `POST /api/unsubscribe`. Confirming a signup writes a new `unsubscribe_token` only when the existing contact has none.

## Cutover notes

1. Keep Vercel live until the owner approves the workers.dev review.
2. Set a new `UNSUBSCRIBE_TOKEN_SECRET` on the Worker. Fill `LEGACY_UNSUBSCRIBE_TOKENS` and leave `UNSUBSCRIBE_LEGACY_FALLBACK=1` on. Old emails keep the legacy token.
3. Point `theplatformrewind.com` at the Worker only after approval. This branch does not change DNS.
4. After the custom domain is attached, `www.theplatformrewind.com` 308-redirects to the apex in the Worker. workers.dev stays `noindex`.
5. Keep the in-app limits. On Cloudflare the Workers rate limiting bindings above share counts across isolates in a location. Vercel has no custom WAF rules today.
6. Sister-site `#rw=` links keep using `REWIND_LINK_SECRET`. No OAuth callbacks are tied to this site.
7. Rawlytics posts to `https://t.theplatformrewind.com/webhook` from this app; that inbound URL does not change with the host move.
8. Canonical and OG URLs in the app still use `https://platformrewind.com`, matching the current live HTML. Change those only as a separate content decision.
