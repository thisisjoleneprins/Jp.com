# joleneprins.com — review build

Astro 7 + TypeScript static site. Content lives in validated JSON under `src/content`, read only through
`src/lib/content.ts` (the single content access layer the Studio backend will replace in milestone 3A).

## Run it

Requires Node ≥ 22.23.4.

```bash
cd ~/Jp.com
npm install
npm run dev          # http://localhost:4321
```

Production build and local preview:

```bash
npm run build && npm run preview   # http://localhost:4321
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

## Git, Vercel and Neon

The site is static. Neon is where content will live once the Studio (milestone 3A) exists: the Studio saves drafts
and publishes in Neon, and every Vercel build pulls the **published** snapshot into `src/content` before building.
Without `DATABASE_URL` nothing changes — builds use the committed files.

Current setup: GitHub `thisisjoleneprins/Jp.com` (work goes to `staging`, then `main`); Neon project
`divine-mountain-77510283`, branch `production`. It was connected once with `bash scripts/neon-setup.sh` (Neon sign-in,
`neon init`, `neon deploy`, migrate, import, verify, build, smoke test, commit). Result: `docs/neon-verification.md`.

`neon deploy` writes the connection string (`DATABASE_URL`) to `.env.local` (or `.env`); every script reads both, and
both are git-ignored. On a new machine: `npx neon@latest login`, then `npx neon@latest env pull`.

For Vercel: import the repo, add `DATABASE_URL` (Neon → Connect → pooled string) under Settings → Environment
Variables for Production and Preview, and deploy. `vercel.json` already sets the build and caching.

`src/content` is now the **last published snapshot**: a build without `DATABASE_URL` still works from it, but edits
belong in Neon (the Studio, 3A). The two unpublished media entries live only in Neon.

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Applies `db/migrations/*.sql` once each (safe to re-run) |
| `npm run db:push` | First import of committed content into Neon (`--dry-run` to preview) |
| `npm run db:pull` | Writes the published snapshot into `src/content` (keeps key order; drafts excluded) |
| `npm run db:verify` | Live check against Neon: connection, schema, content counts, write → publish → read → delete |
| `npm run db:test` | Offline round-trip test on an in-process Postgres (no Neon account needed) |

Tables: `content_documents` (one row per story, page, settings, author, gallery pair, media entry, asset — `draft`
and `published` JSON) and `content_revisions` (every import / save / publish, for history and restore).
Media can move off the repo later by setting `PUBLIC_MEDIA_BASE_URL` (e.g. a Vercel Blob URL) and uploading `public/media`.

Internal notes: `docs/source-map.md` (provenance), `docs/review-notes.md` (conflicts, test results, deferred work) and `docs/decisions-and-gaps.md` (running log).
`_work/` is local scratch (design renders, build archive) and is git-ignored; it can be deleted.
# Jp.com
