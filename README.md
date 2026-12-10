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

## Studio (milestone 3A)

Jolene's private Studio is at `/studio`. In 3A it edits **stories**: list, new draft, write (paragraphs, headings,
pull quotes, lists; photo blocks are kept as they are), choose images from the verified library, save draft, preview
with the real article layout, publish, unpublish. Everything else on the site still comes from `src/content`.

**How a publish reaches the site.** Stories live in Neon (`content_documents`: a working `draft` and a separate
`published` revision, plus `content_revisions` history). Home, `/blog`, every `/blog/<slug>` and `/search-index.json`
are rendered on request from the published revisions; on Vercel they are cached (ISR) and a publish/unpublish refreshes
exactly those pages with `ISR_BYPASS_TOKEN`, so changes are live within seconds while pages stay CDN-fast. All other
pages are prebuilt. The Studio and `/api/studio/*` are never cached, are `noindex`, and require the owner session.
If the database is unreachable, story pages fail with an error — they never fall back to old files.

**Run it locally (private database, never Neon):**

```bash
npm install
npm run studio:owner          # once: owner email + password (hidden); writes a scrypt hash to .env.local
npm run studio:dev            # seeds .data/dev from src/content, starts http://localhost:4321/studio
npx astro dev stop            # stop the dev server
npm run studio:dev -- --reset # start again from the committed content
```

**Tests:** `npm run build && npm run test:studio` runs the full editing journey (75 checks) through the built server
on a throwaway database: draft privacy, publish, search/listing/collection/related freshness, edit-while-live, preview,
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

A Vercel build stops with a clear message if `DATABASE_URL` or `ISR_BYPASS_TOKEN` is missing.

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
