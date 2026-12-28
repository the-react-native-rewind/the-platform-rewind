# The Platform Rewind

A small pixel room with a quantum rig, a VCR and a mothership on the other end of the line. It
signs people up for The React Native Rewind and The Agentic Rewind, then gives them a reason to
come back. The plan, the lore and the model choice are in [PLAN.md](PLAN.md). The previous site
(landing, interviews page, cassette lab) is archived on the `archive/platform-rewind-site-v1` branch.

## The game

- `src/game/`: the canvas engine (`engine.ts`), every sprite drawn in code (`art.ts`, `font.ts`),
  the room map (`room.ts`), the terminal (`Terminal.tsx`), the panels (`Panels.tsx`) and the
  localStorage save (`store.ts`).
- Fast signup: a lime "Subscribe" button sits at the right of the top HUD (also during the intro).
  It opens `QuickSignup.tsx`: email, the same two newsletter boxes and defaults as the terminal,
  inline validation (`quickSignup.ts`), then the "check your inbox" confirmation. It posts to the
  same `/api/subscribe` (honeypot, rate limit and double opt-in unchanged) and awards no shard.
  While it is open the game ignores WASD, arrows, space and Enter; Escape or the backdrop closes
  it. Readers already on a list see a quiet "Newsletters" button, on both a "✓ Subscribed" pill.
- Test hooks: `window.__tprMoonGlitch`, `window.__tprPlayer` and `window.__tprToScreen` exist only
  in development (`NODE_ENV !== "production"`). Production builds and Vercel previews do not have them.
- `src/app/api/mothership`: the chat. Streams from Vercel AI Gateway, or from the scripted
  fallback in `src/lib/mothership/fallback.ts` when no model is configured. Lore and guardrails are
  in `src/lib/mothership/lore.ts`.
- `src/game/sim.ts`: the simulation framing. The room is a render floating in the void: its finished
  border (posts, skirting, a doorway) is always whole; the cyan dissolve starts only outside it. Loose pixels drift off it, the odd RGB-split tear crosses the
  screen and a wireframe grid sits beyond. The moon window glitches every 10 to 30 seconds. Mostly
  (70%) it is the Moon flicker: the Moon keeps its exact shape but turns green, and one or two small
  eyes open on it and glance around (out at the sky, then down into the room, then half shut), in two
  or three hard flashes (55-75 ms, then 85-115 ms, then 50-70 ms on 65% of runs, with 30-55 ms gaps;
  370 ms at most). Otherwise it is a tear, a frame skip or a "render error". `window.__tprMoonGlitch()` (dev only) runs the flicker now,
  `__tprMoonGlitch(150)` freezes it 150 ms in for a screenshot, `__tprMoonGlitch(null)` lets it run. With reduced motion all of it is static.
  The room is drawn at the largest whole-number scale that leaves `VOID_PAD` (12 px) of void around
  it, and a few pixels of wall panels, floorboards and a doorway frame are "half rendered" just past
  each edge (`drawEdgeHints`) before they break up into the wireframe grid. Every prop in the room
  does something: cabinets, the beanbag, the floor lamp (switch), the window and the rest open a
  panel or toggle. The bottom hint strip sits in its own 30 px band, clear of the room.
  With the lamp off the room dims except the window: moonlight lights the wall and frame around it
  and throws the window's shape onto the floor (`moonlightLayer`, dithered steps, drawn "lighter"),
  and a faint neon-blue glow leaks from under the beanbag until it is moved (`drawPortalLeak`).
- The newsletter cabinets keep their arcade look; the full name sits in a taller marquee on top,
  one word per line in the game's 3x5 font (`cabinet()` in `art.ts`).
- The beanbag: "Sit" walks the cadet over and seats them (no dialog; any move stands them up).
  Walking into it from any side for about 1 s pushes it, whether by keys, the d-pad or a tap on the
  floor past it: the cadet leans in with arms out (`drawCadetPushing`), the beanbag wobbles and gives
  a pixel at a time, then slides away and reveals a portal in the floor (`drawHole`: a dark well with
  swirling neon-blue arms, sparkles and a stepped blue glow; still with reduced motion). The A
  button next to it still sits. The shove is saved in localStorage (`beanbag`, one of four fixed offsets) and the hole
  is solid. For now it only has a short look-at text.
- `src/game/art-extra.ts`: the partner stage and cabinets, the tilted floor plank and the hidden
  chamber under it (`maps.chamber` in `room.ts`, with LOG 000 as its lore item; a bonus, not a shard).
- `src/game/TapeDeck.tsx`: the tape deck (the v1 cassette deck: shelf, pull-out spines, front slot,
  HUD). Clicking a spine takes the tape to the "In hand" spot above the shelf (clicking another
  swaps them); double-click, double-tap, Enter or a drag into the deck inserts it. `src/game/Corkboard.tsx`: the full-screen corkboard.
- `src/app/api/access`: swaps a signed link from TRNR or TAR (`/#rw=<token>`, fragment only) for a
  chat access token. Tokens are in `src/lib/rewind/token.ts`.

## The corkboard and the partner cabinets

Both are plain data, so changing them never touches the game code.

- `src/data/board.ts`: events, photos, sticky notes, the pinned centrepiece and partners. An event
  with `date: null` shows "Date to be pinned", and its `todo` shows as an amber tag on the board.
  Events split into "Coming up" and "Been there" by today's date. The latest tape is not listed here:
  the board reads it from `src/lib/videos.ts` (`featuredVideo()`), so a new upload shows up by itself.
  Photos live in `public/photos/` and must be real. Keep the note that says `4`: it is a telescope digit.
- `src/data/partnerCabinets.ts`: the two partner cabinets (`name`, `marquee`, `logo`, `blurb`, `href`,
  `cta`, `colour`). While `placeholder: true` the cabinet says "Your logo here" and links to the
  partnership email.

Still to fill in with real data: the dates and links for AI Coding Summit Berlin, JSNation Amsterdam
2026 and React Summit 2026, a link for React Day Berlin, the partner names and logos, and the two partners.

## Drawing your own sprites

Every sprite is drawn in code, so the game works with no image files at all. To use your own art,
put a PNG sprite sheet in `public/sprites/` and list it in `public/sprites/manifest.json`:

```json
{
  "defaults": { "frameWidth": 32, "frameHeight": 32 },
  "sprites": {
    "cadet": { "file": "cadet.png", "directions": ["down", "left", "right", "up"], "frames": 4, "idleFrame": 0, "anchor": { "x": 16, "y": 31 } },
    "cat": { "file": "cat.png", "frames": 2, "fps": 2, "anchor": { "x": 16, "y": 31 } }
  }
}
```

- **Names.** `cadet`, `cat`, `vcr`, `tar`, `trnr`, `partner-a`, `partner-b`, `plant`, `crate`,
  `telescope`, `lamp`, `beanbag`. Anything else is ignored.
- **Characters** (`cadet`): one row per direction, in the order of `directions`, and one column per
  walk frame. The default is 4 directions × 4 frames of 32×32, so a 128×128 sheet.
  `public/sprites/templates/cadet-template.png` is an empty grid with the anchor marked in each frame.
  `idleFrame` is the column shown when standing still.
- **Props**: one row; `frames` columns loop at `fps`.
- **Anchor**: the pixel of a frame that sits on the floor, usually the middle of the feet. The default
  is bottom centre. Each prop's anchor goes on its floor point in `PROP_SPOTS` (`src/game/sprites.ts`).
- **Size**: a frame can be 4 to 256 px each way. The room is 384×224 native pixels, so a cadet about
  20 px tall and a cabinet about 40 px tall match the rest of the room.
- **Fallback**: a missing, malformed or unloadable sheet falls back to the code-drawn sprite. File
  names must be plain `name.png` inside `public/sprites/`. Only the look changes: collisions and
  interaction spots stay where they are.

Draw at 1× with no anti-aliasing and a transparent background. The game scales by whole numbers.

## The blog

`/blog` is a Markdown section. Posts live in `content/blog/` as `.md` files with YAML frontmatter:

```md
---
title: A clear title
date: 2026-12-18
category: Practice
excerpt: One or two sentences for the index.
description: Optional. Used for the page description and Open Graph. Falls back to the excerpt.
---

Write the article in Markdown. Headings, lists, blockquotes, links, inline code and fenced code blocks are supported.
```

The loader in `src/lib/blog.ts` reads those files, sorts by date, estimates reading time, and feeds `generateStaticParams` plus per-post metadata. Add a new file, keep the slug as the filename, and the index and article routes pick it up on the next build.

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without provider credentials, development logs the signup and the terminal says it was a preview and nothing was sent. Without AI Gateway credentials the Mothership answers from its script.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

A CI workflow (`npm ci`, lint, typecheck, tests, `npm audit --omit=dev --audit-level=high`) is ready on a local branch and lands once the GitHub token can push workflow files.

## Deploying on Vercel

> [!IMPORTANT]
> **REQUIRED before going live:** add the Vercel WAF rate-limit rules for `POST /api/subscribe` (8 requests per 10 minutes per IP) and `POST /api/mothership` (20 per 10 minutes per IP), and an AI Gateway budget. Steps are under [Abuse limits](#abuse-limits).

Import this repository as a Next.js project. Production needs the env vars below or the form will refuse the signup instead of claiming it worked. Point the domain `platformrewind.com` at the project once the name is registered.

## Release coordination

> [!IMPORTANT]
> This branch must ship together with the TAR and TRNR link patches: TAR `2416bde` and TRNR `38d14ca`, both on their local `feat/platform-rewind-link` branches. They sign `#rw=` links with `HMAC-SHA256(REWIND_LINK_SECRET, "rw:link")` as the key, instead of the raw secret. Links signed by an older version fail verification after this merge, so deploy all three together. The patches stay inert until `PLATFORM_REWIND_LINK_SECRET` (same value as this site's `REWIND_LINK_SECRET`) is set on those projects.

## Safe release order

1. Franz adds the Vercel WAF rate-limit rule for `POST /api/subscribe` (plus `POST /api/mothership`). See [Abuse limits](#abuse-limits).
2. Merge with both `REWIND_LINK_SECRET` and `REWIND_ACCESS_SECRET` unset, so the chat stays scripted. Setting `REWIND_ACCESS_SECRET` on its own turns the model on.
3. Set the AI Gateway budget cap.
4. Set the secrets on all three sites (`PLATFORM_REWIND_LINK_SECRET` on TRNR and TAR, with the same value as this site's `REWIND_LINK_SECRET`) and deploy, shipping the TAR `2416bde` and TRNR `38d14ca` patches together.

## How the existing sites subscribe people

The sibling repositories are private and were not readable from this environment. This is what the live sites show.

**The Agentic Rewind** (`https://www.theagenticrewind.com`, Next.js) posts `{ email, signup_location, issue, attribution, ph_distinct_id }` to its own `/api/subscribe`. A missing or invalid email returns `400` with `"Enter a valid email address."` A success body includes `delivery`, and the page treats `"sent"` as a real confirmation email and anything else as a demo. DNS agrees with Resend: `links.theagenticrewind.com` is a CNAME to `links2.resend-dns.com`, and `send.theagenticrewind.com` SPF-includes Amazon SES, which is how Resend sends. The adapter creates a Resend contact (`POST https://api.resend.com/contacts`) and puts it in `RESEND_AGENTIC_SEGMENT_ID`. If you still have a legacy audience id, set `RESEND_AGENTIC_AUDIENCE_ID` instead and the adapter calls `POST /audiences/:id/contacts`.

**The React Native Rewind** (`https://thereactnativerewind.com`, Next.js) posts the same shape of JSON to its own `/api/subscribe`. An empty body returns `400` `"Email is required"`. The content API is Strapi Cloud at `https://studio.thereactnativerewind.com` (media host `methodical-heart-16fce671bc.media.strapiapp.com`). Public collections include `issues` and `events`. Subscriber-shaped routes (`/api/subscribers` and the other names tried) are `404`, so the list is not a public Strapi collection. The sending domain is MailerLite: SPF includes `_spf.mlsend.com`, and the domain carries a `mailerlite-domain-verification` TXT record. `links.thereactnativerewind.com` also points at Resend, which fits the confirmation mail the site asks people to find in Gmail, separate from the list itself. The adapter adds the address with MailerLite's `POST https://connect.mailerlite.com/api/subscribers`. A Strapi write is available only as a fallback when MailerLite is unset and `STRAPI_URL` plus `STRAPI_API_TOKEN` are set.

## Environment variables

| Name | Required for a live list | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | Yes, for The Agentic Rewind | Resend API key |
| `RESEND_AGENTIC_SEGMENT_ID` | One of segment or audience | Segment to add the contact to |
| `RESEND_AGENTIC_AUDIENCE_ID` | One of segment or audience | Legacy audience id, used only when the segment id is empty |
| `RESEND_REACT_NATIVE_SEGMENT_ID` | Alternative for The React Native Rewind | Resend segment id. Used only when `MAILERLITE_API_KEY` is empty, together with `RESEND_API_KEY` |
| `MAILERLITE_API_KEY` | Yes, for The React Native Rewind (unless the Resend segment above is used) | MailerLite API token |
| `MAILERLITE_GROUP_ID` | No | MailerLite group id |
| `MAILERLITE_STATUS` | No | Defaults to `unconfirmed`, so MailerLite sends its double opt-in email (turn double opt-in on in the account). Other values: `active`, `unsubscribed`, `bounced`, `junk` |
| `CONFIRM_SECRET` | Yes, for any Resend list | Secret that signs confirmation links. Generate with `openssl rand -base64 32` |
| `CONFIRM_FROM` | Yes, for any Resend list | Sender of the confirmation email, e.g. `The Agentic Rewind <hello@theagenticrewind.com>`. Must be on a domain verified in Resend |
| `SITE_URL` | No | Public origin for the confirmation link. Falls back to Vercel's production or deployment URL, and never to the request's Host header |
| `REWIND_LINK_SECRET` | Yes, for the chat and the TRNR/TAR links | Shared by all three sites. Each token kind gets its own key, HMAC-SHA256(secret, `"rw:" + kind`), so the `link` key the sister sites use cannot sign access tokens. At least 16 characters: `openssl rand -base64 32` |
| `REWIND_ACCESS_SECRET` | No, recommended | Held only by this site. When set, access tokens are signed with a key derived from it instead of the shared secret |
| `MOTHERSHIP_DAILY_MODEL_CAP` | No | Model calls per instance per UTC day before the script takes over. Defaults to 2,000 |
| `AI_GATEWAY_MODEL` | No | Model id for the Mothership. Defaults to `google/gemini-2.5-flash-lite` |
| `AI_GATEWAY_API_KEY` | Only off Vercel | AI Gateway key for local runs. On Vercel the project's OIDC token is used and no key is stored |
| `STRAPI_URL` | Only if MailerLite and the Resend segment are unset | Strapi origin, no trailing path |
| `STRAPI_API_TOKEN` | Only if MailerLite and the Resend segment are unset | Strapi API token |
| `STRAPI_SUBSCRIBERS_PATH` | No | Defaults to `/api/subscribers` |
| `STRAPI_EMAIL_FIELD` | No | Defaults to `email` |
| `NEXT_PUBLIC_POSTHOG_KEY` | No | PostHog project key. When unset, analytics is a no-op so local and CI builds stay quiet |
| `NEXT_PUBLIC_POSTHOG_HOST` | No | PostHog API host. Defaults to `https://eu.i.posthog.com` |
| `NEXT_PUBLIC_SITE_ID` | No | PostHog `site` super property on every event. Defaults to `prw` |
| `RAWLYTICS_WEBHOOK_SECRET` | No | Bearer secret for the Rawlytics server webhook. When unset, server-side Rawlytics events are a no-op. The browser pixel does not use this |
| `UNSUBSCRIBE_TOKEN_SECRET` | No | Signs unsubscribe and feedback tokens. Falls back to `SUBSCRIBE_TOKEN_SECRET`, then `CONFIRM_SECRET` |
| `UNSUBSCRIBE_FROM` | No | Sender for unsubscribe-link emails. Falls back to `CONFIRM_FROM` |
| `RESEND_REACT_NATIVE_TOPIC_ID` | No | Resend topic opted out for The React Native Rewind. Defaults to the live topic id |
| `RESEND_AGENTIC_TOPIC_ID` | No | Resend topic opted out for The Agentic Rewind. Defaults to the live topic id |
| `NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID` | No | Notion database for optional unsubscribe feedback. Writes are skipped when unset |

`VERCEL_ENV=production` without the credentials for a chosen newsletter returns an error for that newsletter. If every chosen newsletter is unconfigured, the response is `503` and the terminal shows the error. In any other environment, a missing provider is logged as `[platform-rewind] mock subscribe` and the terminal says it was a preview.

### Double opt-in

Nobody is added to a list just because someone typed their address.

- **MailerLite** (The React Native Rewind): the subscriber is created with status `unconfirmed`, and MailerLite sends its own confirmation email. That email goes out only when double opt-in is switched on in the MailerLite account.
- **Resend** (The Agentic Rewind, and The React Native Rewind when it uses the Resend segment): signing up sends a confirmation email from `CONFIRM_FROM`. The link opens `/confirmed/pending#token=…`, a page with a **Confirm** button that POSTs the token to `/api/confirm`. The token sits in the URL fragment, which browsers never send to the server, so it stays out of request logs. Older `?token=…` links still work for now; the page reads the token and removes it from the address bar with `history.replaceState`. A GET to `/api/confirm` never confirms; it only forwards to the pending page (moving the token into the fragment), so mail scanners that open links cannot subscribe anyone. Both POST routes read at most 2 KB of body as a stream, whatever Content-Length claims, and answer `403` to requests a browser marks `Sec-Fetch-Site: cross-site`. The token is an HMAC-SHA256 signature (key `CONFIRM_SECRET`) over the address, the newsletter and an expiry 24 hours out. Nothing is stored before the click. A valid click adds the contact to the segment, stamps the deterministic `unsubscribe_token` contact property when an unsubscribe secret is configured, records a `newsletter_confirmed` PostHog event (no email property; a missing project key is a no-op), and redirects to `/confirmed/ok`. If the contact already exists, the same property is written with a PATCH after they join the segment; a failed PATCH is logged and does not undo the confirmation. An expired or altered token adds nothing and lands on `/confirmed/expired` or `/confirmed/invalid`. Without `CONFIRM_SECRET` and `CONFIRM_FROM`, a Resend list counts as not configured (preview mock in development, a 503 in production). It never falls back to adding the contact directly.
- The Strapi fallback has no confirmation step. It is used only when MailerLite and the Resend segment are both unset.

### Unsubscribe

Email footers can link to `/unsubscribe?n=rnr&e=…&t=…&s=welcome` (`n` is `rnr`, `arw`, or `all`; `s` is `welcome`, `broadcast`, or `website`). A GET only validates the token and shows a Confirm button. The button POSTs to `/api/unsubscribe`, which opts the contact out of the matching Resend topic and removes them from the segment when one is configured. It never sets Resend's global `unsubscribed` flag, so a later resubscribe still works.

Resend Automations and Broadcasts can store one deterministic `unsubscribe_token` contact property: `HMAC-SHA256(secret, "unsubscribe:" + email.toLowerCase())`. Confirming a signup on this site writes that property onto the Resend contact. Links emailed by `/api/unsubscribe/request-link` use a 7-day signed token instead. After a successful unsubscribe the page offers an optional feedback survey. Feedback is written to Notion when `NOTION_UNSUBSCRIBE_FEEDBACK_DB_ID` is set, and a count-only `unsubscribe_feedback` Rawlytics event is sent with no email and no comment.

On Vercel preview and local runs, `/unsubscribe?preview=confirm` and `/unsubscribe?preview=feedback` render those screens without a live token. Production ignores `preview`.

### Abuse limits

- `/api/subscribe` rejects bodies over 2 KB with a `413`, validates the address, and silently drops signups where the hidden `hp_field` is filled.
- An in-memory rate limit keyed on `x-real-ip` (then the first `x-forwarded-for` entry) allows 8 requests per 10 minutes per address. Entries expire with the window and the map is capped at 5,000 addresses. It is a best-effort guard only: each serverless instance has its own memory, so it does not hold across instances.
- **The AI Gateway budget is the real cost cap for the chat.** Set one on the project before going live (PLAN.md suggests $25 a month). The other limits on `/api/mothership` only slow a single client down; none of them caps spend on its own: 20 messages per IP per 10 minutes, 60 per access token per day, and a per-instance daily ceiling on model calls (`MOTHERSHIP_DAILY_MODEL_CAP`, default 2,000). All three live in memory, so each serverless instance has its own. The route also takes at most 8 KB and the last 12 messages of 400 characters, and caps replies at 180 tokens.
- The model is only called with a signed access token. A signup that is still waiting on its confirmation email gets no token (cooldown repeats included), and the scripted Mothership answers it. The token is minted when the confirmation link is used: `/api/confirm` redirects to `/confirmed/ok#access=…`, and that page stores it for the game. MailerLite sends its own confirmation for The React Native Rewind, so those readers get a token through the signed TRNR link instead. `/confirmed/ok` only keeps `#access=` when `document.referrer` is empty or same-origin. Without `REWIND_LINK_SECRET` (or `REWIND_ACCESS_SECRET`), production never calls the model.
- **TRNR signups made on this site go to MailerLite**, which confirms them itself and never calls `/api/confirm`. Those readers unlock the chat only through a `#rw=` link from The React Native Rewind site; until then the scripted Mothership answers them.
- A per-address cooldown allows one confirmation email per address per list every 10 minutes (Resend and MailerLite). A repeat signup gets the same answer but sends nothing. Also in memory, bounded the same way, and per instance.

> [!IMPORTANT]
> **REQUIRED before going live: a Vercel WAF rate-limit rule on `POST /api/subscribe`.**
> The in-memory limits above do not hold across serverless instances. Without the WAF rule, anyone can make the site send confirmation emails to arbitrary addresses, which burns the Resend quota and the sender's reputation. Rate limiting is on every Vercel plan (Hobby gets one rule).
>
> 1. Vercel dashboard → this project → **Firewall** → **Configure** → **+ New Rule**.
> 2. Name: `subscribe rate limit`. If: **Request Path** *Equals* `/api/subscribe` AND **Method** *Equals* `POST`.
> 3. Then: **Rate Limit** → **Fixed Window**, key **IP**, time window **600s**, request limit **8**, action **Too Many Requests (429)**. (Use **Log** first if you want to watch it before it blocks.)
> 4. **Save Rule** → **Review Changes** → **Publish**.
>
> Add the same kind of rule for `POST /api/mothership` (600s, 20 requests). On Pro, a rule for `POST /api/confirm` with a looser limit is a sensible extra.

### Security headers

`next.config.ts` sets a Content Security Policy, HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every route. The policy allows exactly what the game uses: its own scripts, fonts and routes, and player frames on `youtube-nocookie.com` for the tape deck (an embed, so no YouTube script runs on this origin; the deck buttons talk to it with `postMessage`), video thumbnails from `i.ytimg.com` for the latest tape on the corkboard, PostHog (`https://*.posthog.com`) for product analytics, and Rawlytics (`https://t.theplatformrewind.com`) for first-party analytics. Add a host there before embedding anything new. `script-src` keeps `'unsafe-inline'` because Next.js inlines its bootstrap scripts and a nonce would make every page dynamic.

One address can succeed while another fails. The response is `207` and the terminal names both outcomes. The form also ignores a filled honeypot field named `hp_field`.

## Interviews and podcasts

The VCR in the room plays the episodes in `src/lib/videos.ts`, which come from the public YouTube feed of The Platform Rewind channel (`https://www.youtube.com/feeds/videos.xml?channel_id=UC0zRY459oOhRE6UoHjIwTvQ`). Shorts are left out. Each entry has `videoId`, `title`, `guest`, `date` (YYYY-MM-DD), `show` (`TRNR`, `TAR` or `Platform`) and `kind`. `hidden: true` keeps a private or not-yet-live video off the shelf; delete the flag when it goes public. A tape loads a `youtube-nocookie.com` embed only when someone presses it.

## Round 8 notes

- **Signup copy.** The terminal welcome (`src/lib/mothership/welcome.ts`) and the HUD form both say it
  plainly: a free email newsletter signup for The React Native Rewind and The Agentic Rewind, with a
  confirmation email for each. The API behaviour is unchanged.
- **The couch is the purple beanbag.** It is pushed like a box, one 8 px grid step per shove, in all four
  directions (`pushedFrom` in `room.ts`), and cannot go through walls or furniture. Its position is saved
  (`beanbag` in `tpr.v1`; saves from before the grid are snapped onto it). The hole it hid is walkable.
- **The vent.** The floor lamp now stands 24 px further right, leaving a path from the right of the room
  to the top-left corner. A vent panel sits on the wall above that corner. With the beanbag pushed up
  against the wall under it (`ventReady`), the vent can be opened: a short "out through the vent" scene
  (nothing out there yet), then back into the room. Opening it is saved (`vent`).
- **After dark.** With the lamp off Pixel the cat wakes with glowing eyes and roams (`cat.ts`); the
  moonlight is drawn on the floor and walls before the objects and the cadet, which block it and cast
  pixel-stepped shadows; the portal and the glow under the beanbag are drawn after the darkness, so
  they keep full brightness.
- **Carpet and cabinets.** The carpet has no outline, and its alien wears two patches (an atom for TRNR, a
  face for TAR). Cabinet names are two lines at most (`labels.ts`).
