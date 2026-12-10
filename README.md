# joleneprins.com — review build

Astro 7 + TypeScript static site. Content lives in validated JSON under `src/content`, read only through
`src/lib/content.ts` (the single content access layer the Studio backend will replace in milestone 3A).

## Run it

Requires Node ≥ 22.23.4.

```bash
cd ~/Jp.com
npm install
npm run studio:dev   # http://localhost:4321 (private local database; see Studio)
```

Production build and local preview:

```bash
npm run build && npm run start     # http://localhost:4321 (needs DATABASE_URL; see Studio)
npm run check                      # astro check (types) + media/alt-text check
```

A clean checkout builds without iCloud access: the selected, optimised media are committed in `public/media`.

## Content

| What | Where |
| --- | --- |
| Navigation, footer, collections | `src/content/site/settings.json` |
| Short author bio (articles) | `src/content/site/author.json` |
| Page copy (Home, My Story, Blog, Coaching, Contact) | `src/content/pages/*.json` |
| Stories (one file each, block body) | `src/content/stories/*.json` |
| Gallery pairs (ordered) | `src/content/gallery.json` |
| Media entries | `src/content/media.json` |
| Asset registry (paths, sizes, alt, credit) | `src/content/assets/assets.json` (generated) |
| Schemas | `src/lib/schema.ts` |

Every reference (asset ids, slugs) is checked at build time; a bad reference fails the build.
Only `status: "published"` stories, gallery pairs and media entries reach the site and the search index.

## Regenerating media from the iCloud sources

```bash
pip install Pillow pillow-heif python-snappy   # ffmpeg must also be installed
JP_ASSET_ROOT="$HOME/Library/Mobile Documents/com~apple~CloudDocs/JP Website" npm run assets
```

Only files listed in `scripts/assets.config.json` (site, gallery, media) and `scripts/assets.stories.json`
(story images, written by the promote step) are read. Requirements: `pip install Pillow pillow-heif python-snappy`, ffmpeg.
`npm run assets -- --only story-<slug>` regenerates one story's images. `npm run gateway` re-derives the hero gateway layer and framed clip (G1).

## Adding or updating a story

```bash
JP_ASSET_ROOT="…/JP Website" npm run import -- <slug>     # stage from scripts/stories.manifest.json → staging/ + proof report
#   read staging/reports/<slug>.md; add alt text for its images to scripts/story-alts.json
npm run promote -- <slug> --publish                        # refuses failed proofs, existing files (unless --replace), missing alt text
JP_ASSET_ROOT="…/JP Website" npm run assets -- --only story-<slug>
npm run check && npm run build
```

## How images stay sharp and fast

`npm run assets` cuts every image into the widths it can actually be shown at (480 → 2400 px, capped per image in
`scripts/assets.config.json`), in AVIF, WebP and one JPEG fallback, converted to sRGB. File names carry a content hash,
so `vercel.json` lets browsers cache `/media/*` forever. `src/components/Picture.astro` writes the `<picture>`; the
browser downloads only the smallest file that is sharp on that screen. The Home hero preloads its still image and
font, and the windmill clip starts after the page has loaded (never on Save-Data / slow connections / reduced motion).

| Page (Lighthouse, median of 3) | Before | After |
| --- | --- | --- |
| Home, mobile | 88 · LCP 3.9 s · 4.17 MB | 100 · LCP 1.8 s · 1.43 MB |
| Home, desktop | 93 · CLS 0.099 | 100 · LCP 0.7 s · CLS 0 |
| Blog, mobile | 97 · LCP 2.5 s · 0.38 MB | 100 · LCP 1.5 s · 0.25 MB |
| Article, mobile | 100 · LCP 1.8 s · 0.48 MB | 100 · LCP 1.7 s · 0.24 MB |

## Studio (milestones 3A + 3B)

Jolene's private Studio is at `/studio`. Everything she changes stays private until she presses **Publish**.

| Section | What she edits |
| --- | --- |
| Stories | list, new draft, **Import from Word (.docx)**, paragraphs / headings / pull quotes / lists / notes / photos (one or a pair), images, preview, publish, unpublish |
| Pages | Home (hero text, “Read more”, button, background image, windmill animation on/off, quote, headings, slider length), My Story, Blog page, Coaching (3 tiles incl. expanded text and buttons), Contact options |
| Gallery | the 22 photo pairs: order, subject, India / Netherlands photo, show or hide |
| Press | media entries incl. magazine-issue links, order, show or hide |
| Images | upload, replace (the original stays if the new file fails), alt text, credit, focus point (keeps the subject in view on phones), where-used; delete only when unused |
| Site | menu (order, labels, links), footer, collection names, author bio |

Every text field has **✦ Suggest**: only that field and the instruction are sent to the AI; the proposal is shown next
to the original and is used only if she accepts it (still unsaved). AI can never save or publish.

**How a publish reaches the site.** All content lives in Neon (`content_documents`: a working `draft` and a separate
`published` revision, plus `content_revisions` history). Every public page and `/search-index.json` is rendered on
request from the published revisions (`src/lib/content.ts`, one read per kind per request); on Vercel the pages are
cached (ISR) and a publish refreshes exactly the affected pages with `ISR_BYPASS_TOKEN` (menu, author or image changes
refresh every page), so changes are live within seconds while pages stay CDN-fast. Previews render the real page
views (`src/views`) with drafts layered on top, owner-only. Uploaded images are served from `/m/…`: published ones
publicly with year-long caching, new drafts only to the signed-in owner. The Studio and `/api/studio/*` are never cached, are `noindex`, and require the owner session.
If the database is unreachable, story pages fail with an error — they never fall back to old files.

**Run it locally (private database, never Neon):**

```bash
npm install
npm run studio:owner          # once: owner email + password (hidden); writes a scrypt hash to .env.local
npm run studio:dev            # seeds .data/dev from src/content, starts http://localhost:4321/studio (uploads → .data/media)
AI_PROVIDER=test npm run studio:dev   # try ✦ Suggest without an AI key
npx astro dev stop            # stop the dev server
npm run studio:dev -- --reset # start again from the committed content
```

**Tests:** `npm run build && npm run test:3b` runs the 3B owner walkthrough (100 checks: homepage image, coaching
tile, gallery order and shapes, media entry, Word import with a photo pair, AI accept/discard, menu/footer/author,
stale saves, invalid input, upload/replace/delete rules, restart). `npm run test:studio` runs the 3A story journey (75 checks)
through the built server on a throwaway database: draft privacy, publish, search/listing/collection/related freshness, edit-while-live, preview,
republish, unpublish, competing saves, invalid input, logged-out access, sign-out, session expiry, restart, seed re-run
keeping owner edits, and clean-up back to the baseline. `npm run db:test` checks the seed/import offline.

**Sign-in.** One configured owner (`STUDIO_OWNER_EMAIL`, `STUDIO_OWNER_PASSWORD_HASH`). Sessions are server-side (7
days, HttpOnly SameSite=Lax cookie holding a random token; only its hash is stored), ended by Sign out, by expiry, or
by changing the owner password. Failed sign-ins are throttled per address+email, per address and per email (10 min).
Every write must come from the site itself (Origin check). Hosts the site answers on are listed in
`astro.config.mjs → security.allowedDomains` — add any new custom domain there.

**Environment variables** (Vercel → Settings → Environment Variables, Production + Preview; locally `.env.local`):

| Name | What |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string (written by `neon deploy`) |
| `STUDIO_OWNER_EMAIL` | The owner's sign-in email |
| `STUDIO_OWNER_PASSWORD_HASH` | `scrypt:…` hash from `npm run studio:owner` (never the password) |
| `ISR_BYPASS_TOKEN` | ≥ 32 random characters (also created by `npm run studio:owner`); refreshes cached pages on publish |
| `BLOB_READ_WRITE_TOKEN` | Image uploads on Vercel: create a Blob store in Vercel → Storage and connect it (adds this automatically). Locally uploads go to `.data/media` (or `MEDIA_STORE_DIR`) |
| `ANTHROPIC_API_KEY` | ✦ Suggest. Without it the Studio says suggestions are off and manual editing works as normal. `AI_MODEL` overrides the model (default `claude-sonnet-5-5`); `AI_PROVIDER=test` uses the labelled test adapter (no model call) |

A Vercel build stops with a clear message if `DATABASE_URL` or `ISR_BYPASS_TOKEN` is missing.

## Coaching bookings (Phase 4)

Visitors can book Jolene’s free 30-minute introduction from the Coaching page. Two providers are supported; the event
URL decides which one a deployment uses:

| Provider | Event URL | Calendars it can use |
| --- | --- | --- |
| **Cal.com** — use this with an **Apple account / Apple Calendar** | `https://cal.com/<account>/<event>` or `https://cal.com/team/<team>/<event>` | Apple iCloud Calendar (Apple ID + app-specific password), Google, Outlook |
| Calendly | `https://calendly.com/<account>/<event>` | Google, Outlook/Office 365, Exchange. **No new iCloud connections since 20 Aug 2024** (only iCloud links made before then still work) |

The provider owns availability, calendar conflicts, confirmation emails, rescheduling and cancellation; this site stores
nothing about bookings (no appointment database, calendar API or webhooks) and never sees Jolene’s Apple ID password.

**Apple setup (Cal.com, done by Jolene in her browser):** create a Cal.com account (her iCloud email address is fine) →
turn on two-factor authentication for her Apple ID if it isn’t on → at appleid.apple.com → *Sign-In and Security* →
*App-Specific Passwords* create one named “Cal.com” → in Cal.com *Settings → Calendars → Add calendar → Apple Calendar*
enter her Apple ID and that app-specific password → choose which iCloud calendars count as busy and which one receives
new bookings → create the 30-minute intake event and copy its link (`https://cal.com/<her-name>/<event>`) for
`BOOKING_EVENT_URL`. The app-specific password can be revoked at appleid.apple.com at any time.

**Settings** (deployment only — not editable in the Studio and never sent to AI suggestions):

| Name | Value |
| --- | --- |
| `BOOKING_ENABLED` | `true` to switch booking on; anything else = off |
| `BOOKING_EVENT_URL` | the public URL of ONE event: `https://cal.com/<account>/<event>` (Apple Calendar route) or `https://calendly.com/<account>/<event>` (https, no `?` or `#`) |

Off, missing or invalid → no booking section, no Calendly code, and the Coaching buttons keep going to
`/contact#coaching` (the default). On → a “Book a free 30-minute introduction” section appears below the closing text,
and the Individuals, Artists & Creatives and closing buttons go to it **only while their target is still
`/contact#coaching`** (labels and any other destination set in the Studio are kept; Organisations keeps its own
enquiry; My Story and Contact are unchanged). the provider’s script loads only when a visitor presses *Choose a time*; the
*Open the booking page on …* link and *Send an enquiry* (`/contact#coaching`) are always there, also when the
script is blocked. Studio previews show a placeholder and never load a calendar.

**Changing the settings on Vercel** needs a redeploy (environment variables apply to new deployments; the new
deployment also starts with a fresh page cache). Verify the current version: `curl -s https://<site>/coaching | grep -o
'data-booking="[a-z]*"'` → `enabled` when on, nothing when off. In Phase 4 set the variables for **Preview only**;
production stays off until Phase 6. Rollback = `BOOKING_ENABLED=false` + redeploy.

**Tests:** `npm run build && npm run test:4a` (93 server checks: every configuration state for both providers, CTA
routing with published content and private previews, no scheduler code on other pages, rollback) and
`npm run test:4a:browser` (24 checks in Chrome/Brave with intercepted Calendly and Cal.com test schedulers: no requests
before activation, keyboard, blocked script, phone, preview). Neither contacts a provider or a real calendar.

## Git, Vercel and Neon

GitHub `thisisjoleneprins/Jp.com` (work goes to `staging`, then `main`); Neon project `divine-mountain-77510283`,
branch `production` (connected with `bash scripts/neon-setup.sh`; result in `docs/neon-verification.md`). `neon deploy`
writes `DATABASE_URL` to `.env.local`; every script reads `.env` and `.env.local`, both git-ignored. On a new machine:
`npx neon@latest login`, then `npx neon@latest env pull`.

`src/content` is the **seed input** (and the source for pages not yet editable in the Studio). It is never
overwritten from the database. `npm run db:push` brings Neon in line with it but never touches a document the owner
has edited in the Studio.

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Applies `db/migrations/*.sql` once each (safe to re-run) |
| `npm run db:push` | Seed/import from `src/content`; keeps Studio edits; safe to re-run (`--dry-run` to preview) |
| `npm run db:verify` | Live check against Neon: connection, schema, content counts, write → publish → read → delete |
| `npm run db:pull -- --out <dir>` | Export the published snapshot to a folder (drafts excluded) |
| `npm run db:test` | Offline round-trip test on an in-process Postgres (no Neon account needed) |

Vercel serves `/media` and `/_astro` with year-long immutable caching (`scripts/vercel-postbuild.mjs` adds the
`/media` rule, because the adapter's build output ignores `vercel.json` headers). Media can move off the repo later by
setting `PUBLIC_MEDIA_BASE_URL` (e.g. a Vercel Blob URL) and uploading `public/media`.

Internal notes: `docs/source-map.md` (provenance), `docs/review-notes.md` (conflicts, test results, deferred work) and `docs/decisions-and-gaps.md` (running log).
`_work/` is local scratch (design renders, build archive) and is git-ignored; it can be deleted.
# Jp.com
