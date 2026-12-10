# Decisions and gaps log

Running log across every milestone brief. Items are appended after each run and never deleted. When an item is settled, its status changes to Resolved, with the date and the answer.
Status: **Open** (waiting on Jolene/owner), **Provisional** (built one way, needs confirmation), **Resolved**.

## Milestone F1–F4 · Foundation draft (4 Dec 2026)

### Decisions needed

| ID | Item | What the draft does now | Status |
| --- | --- | --- | --- |
| D1 | Coaching section heading: the final copy gives “…Individuals, Groups and Organisations” and “…Individuals, Teams and Schools”, and neither fits the tiles | Uses “Coaching for Individuals, Teams and Schools” | Provisional |
| D2 | Coaching tile set: the notes name Groups & Workshops, the copy has Companies & Organisations / Individuals / Artists & Creatives | Uses the three fully written tiles | Provisional |
| D3 | Coaching headline: Pages says “What You Don't See Drives What You Do.”, Keynote says “Better Communication Starts Between People” | Uses the final Pages copy | Provisional |
| D4 | Coaching intro mentions “schools”, but there is no schools tile | Verbatim | Open |
| D5 | Individuals tile repeats two sentences in the source | Published verbatim; Jolene to pick one of each | Open |
| D6 | Former series names (Beyond the Saree / Beyond Wooden Shoes) in the author bio, My Story and blog intro | Verbatim; labels use Beyond Two Worlds / Beyond the Work | Open |
| D7 | Blog page headline: the source folder is empty | “Thoughts Unleashed” from the old design | Provisional |
| D8 | “HORN PLEASE!” title casing | “Horn Please!” as in the article export | Provisional |
| D9 | Contact emails coaching@ / info@joleneprins.com come from the final copy | Shown as mailto links; inboxes must exist before launch | Open |
| D10 | Home quote “same effect as the THEY website” | Not implemented; the effect needs to be specified | Open |
| D11 | Gallery intro line “Same scene, different shores, shared emotions” | Not used (Home copy gives only the title) | Open |
| D12 | Image picks: My Story DSC_2244; coaching tiles DSC_0868 / DSC_0777 / DSC_1137; coaching hero 3679 | Used | Provisional |
| D13 | Typo fix “things.Sometimes” in the Artists tile (only wording change made) | Space inserted | Provisional |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G1 | Gateway-over-windmill moving overlay: no clean foreground layer | **4 Dec (Phase 2):** gateway layer derived from the composite (`scripts/derive_gateway.py`); the windmill turns, then the gateway moves in; composite kept for reduced motion. Jolene to approve the look (lavender bed stays in the foreground layer) | Provisional |
| G2 | WordPress lehenga video not located | Photo fallback (authorised) | Open |
| G3 | Helvetica Now webfont files missing | Falls back to Helvetica Neue / Helvetica / Arial | Open |
| G4 | No logo file | JP monogram + wordmark in live text | Open |
| G5 | No author photo | Crop of coaching shoot DSC_0807 as stand-in | Open |
| G6 | Story dates, captions and main-image credits have no evidence | Omitted; still none for all 29 stories (Cultural Immersion's ‘Date written: 22 August 2025’ is a writing date, not a publication date). Undated stories use a stable editorial order (D19) | Open |
| G7 | Valentine story has no portrait crop in Images Blogs_resized | Wide banner layout used; same for Eavesdropping, The Hazing Ritual, Finally going home and The Tap (no artboard crop supplied) | Open |
| G8 | Media entries Alfrik, Business Leaders Review, Businesspress, All Around Worlds, India Insight Festival not verified | **4 Dec:** Business Leaders Review, Businesspress.online and All Around Worlds verified and published. Alfrik (page unreachable) and India Insight Festival (site unreachable; event listing) still held | Open (2 left) |
| G9 | Gallery: file numbering does not reliably mean India first; Bench crop doesn't match its originals | **Resolved 4 Dec:** all 22 subjects verified against labelled originals (5 are Netherlands-first by number; Bench verified by eye); ledger in source map | Resolved |
| G10 | Social links, policy pages, newsletter form | Not shown until real targets / working sign-up | Open |
| G11 | Booking not live | Intake CTAs go to /contact#coaching | Open |
| G12 | Draft sets noindex on all pages | Remove at launch (6) | Open |
| G13 | Browser review ran in headless Chrome in the sandbox, not on the Mac | Phase 2 review also headless (Chrome, 1440×900 / 390×844). Aditya spotted the slider scroll trap on the Mac (fixed 4 Dec) — keep reviewing in Brave/Safari | Open |

## Milestone 2 · Content and search (4 Dec 2026)

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D14 | *Dealing with the Dutch* (BTS folder) is written by a THEY team member, not Jolene | Held; publish as a guest post (needs author name/photo) or drop? | Open |
| D15 | *First Steps to Independence* still has a LinkedIn intro and an undecided “Quote Option” (two candidate pull quotes); its main image is also filed under Cultural Immersion; extra images are uncredited comps | Held until Jolene picks the quote and images | Open |
| D16 | Wording slips kept verbatim (source is final): Hazing — “It’s is”, “as part It’s all part of”, “Talfrette” vs subhead “Talferette”; Gap Year pull quote ends “? “”; Negotiating heading “…sales deal..”; title “Running late, right on Time.” (trailing full stop); Pushkar heading ‘Puskhar 2.0’; Simple Habit “I’n not sure”; “Why isn’t this going faster?!?” | Published verbatim; Jolene to correct or confirm | Open |
| D17 | In-article image placement is not in the sources | Rule: pair before the 2nd section heading (else after ~40% of the text); 3rd image near the end. Jolene to confirm per story | Provisional |
| D18 | Image choices where the folder offers alternatives: Cultural Immersion crop set (‘… for website’ vs ‘2 …’); Indian men — portrait crop of the Fesenko photo; Running late — desktop banner, not the Insta image; Addiction — banner instead of the portrait original | As listed | Provisional |
| D19 | Undated stories need an order | Stable editorial order interleaving BTS / BWS / Beyond the Work by series number; replace with publication dates if Jolene has them | Provisional |
| D20 | Shoot / phone photos without a credit in the filename (IMG_…, DSC_…, 317A…, A83I…) | Shown without credit; filenames ‘Credit JolenePrins’ credited to Jolene Prins. Confirm photographer credits | Open |
| D21 | List features: Businesspress names only “Jolene P.”; All Around Worlds shows no date | Published as ‘List feature’, with her entry line; no date for All Around Worlds | Provisional |
| D22 | Gallery: both Tower originals are labelled IN (one is Amsterdam’s Munttoren); all 22 pairs now on Home | Country by subject; all 22 shown in source order 1–22. Jolene may prefer a selection | Provisional |
| D23 | Excerpted subheads (short lines repeated from the next paragraph) are set as headings, like the article export | Applied across the archive; bold double-quoted lines are pull quotes | Provisional |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G14 | No wide main image for *The other side of the house*, *Why isn’t this going faster?!?* and *(Re)Discovering Pushkar* (only 610 px card banners) | Soft on the large Home slider when these rotate in; supply wide originals | Open |
| G15 | *Finally going home* (10 unselected candidates, 8 uncredited 1024 px comps) and *Cultural Immersion* (loose options) have no selected inline images | Published without inline figures | Open |
| G16 | `public/media` is 107 MB (inline images up to 2120 px, 22 gallery pairs) | **4 Dec (performance):** pages now download far less (Home 4.2 → 1.4 MB), but the folder grew to 162 MB because every image has AVIF + WebP sizes. Tracked under G19 | Superseded by G19 |
| G17 | Search index is rebuilt per build; dynamic freshness after a Studio publish | **4 Dec:** decided — Studio publish triggers a Vercel rebuild that pulls from Neon (D26), so search refreshes with every publish. Deploy hook itself lands in 3A | **10 Dec:** the search index is now rendered from the published stories on request and refreshed on every publish/unpublish (D33); locally immediate | Resolved |
| G18 | 27 superseded media files (old gallery crops, unframed clip, unused poster size) moved to `_work/orphaned-media/` (git-ignored) because this session can’t delete | **4 Dec:** the media rebuild moved about 1,600 more there (old fixed-width names). Delete `_work/` when convenient; it is not committed | Open |

## Milestone 2.5 · Speed, image quality, Git and Neon foundation (4 Dec 2026)

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D24 | Image quality vs weight | Every image is cut to the sizes it can actually show (up to 2400 px for full-width heroes, 1400 px gallery, 2000 px inline), served as AVIF → WebP → JPEG, colour-corrected to sRGB; the browser picks the smallest that is sharp on that screen. Text-free photos stay visually lossless at AVIF q58 / WebP q80 — Jolene to confirm on a retina screen | Provisional |
| D25 | Home hero motion on slow connections | The still image paints first; the windmill clip (0.7 MB, or 1.9 MB on large/retina screens) starts only after the page has loaded, and never on Save-Data, 2G/3G or reduced-motion | Provisional |
| D26 | Where content lives once Neon is connected | Neon becomes the source of truth for content; the site stays fully static. Each Vercel build pulls the **published** snapshot from Neon; drafts never leave the database. Until `DATABASE_URL` is set, builds use the committed `src/content` exactly as today | Provisional | **10 Dec:** superseded by D33 — stories are read from Neon at request time; builds no longer pull a snapshot | Superseded |
| D27 | First import into Neon | `npm run db:push` imports the committed content once and refuses to run again on a non-empty database (protects Studio edits). After that, edit content in the Studio (3A), not in the JSON files | Provisional |
| D28 | Where media is hosted | Kept in the repo under `/media` for now; every URL goes through `PUBLIC_MEDIA_BASE_URL`, so moving it to Vercel Blob or a CDN is a setting plus an upload, no code change | Open (decide by launch) |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G19 | `public/media` is 162 MB (AVIF 57 MB, WebP 79 MB, JPEG 28 MB, MP4 2.5 MB) — fine for GitHub (largest file < 3 MB) but makes clones and deploys slow and grows with every re-encode | Move media to Vercel Blob / a CDN at launch (D28); until then commit as-is | Open |
| G20 | Git, GitHub, Vercel and Neon accounts are not connected yet | **6 Dec:** GitHub (`thisisjoleneprins/Jp.com`, `staging`) and Neon (`divine-mountain-77510283`) connected; Vercel still to import the repo and set `DATABASE_URL` → G25 | Partly resolved |
| G21 | New packages (`@neondatabase/serverless`, `@electric-sql/pglite`) are in `package.json` / `package-lock.json` but not installed on the Mac | **6 Dec:** `scripts/neon-setup.sh` ran `npm ci` on the Mac | Resolved |
| G22 | Neon path tested against an in-process Postgres (PGlite), not a live Neon database | **6 Dec:** run against live Neon — migrate, import, `db:verify`, build pulled from Neon, site smoke test; output in `docs/neon-verification.md` | Resolved |
| G23 | Studio publish → rebuild needs a Vercel deploy hook and owner login | Part of 3A | **10 Dec:** no deploy hook needed — publish refreshes the cached pages directly (D33); owner login built (D34) | Resolved |
| G24 | Performance measured with Lighthouse in the sandbox (simulated Moto G / desktop), not on a real phone or the live host | Re-measure on the Vercel preview URL (PageSpeed Insights) after the first deploy | Open |

## Milestone 2.6 · Git and Neon connected (6 Dec 2026)

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D29 | Branches | Work is committed to `staging`; `main` is updated when a milestone is approved. Vercel production should follow `main`, previews `staging` | Provisional |
| D30 | `src/content` after the move to Neon | Kept in Git as the last published snapshot (a fallback build source); the two unpublished media entries (Alfrik, India Insight Festival) were removed from the files and live only in Neon | Provisional | **10 Dec:** reversed — the brief keeps the original JSON as migration input; the two draft entries are restored in `media.json` (D39) | Superseded |
| D31 | Media files stay in Git / Vercel, not in Neon | Postgres holds text and the asset registry (paths, sizes, alt text, credits); the image and video files stay as hashed files served from the CDN with year-long caching. Moving them to object storage later is the `PUBLIC_MEDIA_BASE_URL` switch (D28) | Provisional |
| D32 | Neon agent tooling | `neon init -y` wrote `neon.ts` (Neon Auth off, 7-day expiry for new non-default branches; no secrets — committed) and `.neon` (project ids; git-ignored by Neon). It also installed the Neon plugin for Claude Code, Claude Desktop, Codex and VS Code, and Neon skills + MCP for GitHub Copilot CLI, at user level on the Mac (outside the repo). Packages `@neon/config` and `@neon/env` were added for `neon.ts` | Provisional |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G25 | Vercel project not yet created for this repo | Import `thisisjoleneprins/Jp.com`, set `DATABASE_URL`, production branch `main`; then re-measure speed on the live URL (G24) | Open |
| G26 | Neon and GitHub are unreachable from Claude's sandbox (network allowlist) | Neon commands, sign-in and pushes run on the Mac (`scripts/neon-setup.sh`, `scripts/neon-finish.sh`); Claude prepares and tests offline | Open |
| G27 | `neon init` minted an account-wide Neon API key for the GitHub Copilot CLI MCP config (`~/.copilot/mcp-config.json`, key id 3616980) | Not used by the website. Revoke in Neon → Account → API keys (or `npx neon@latest api-keys revoke 3616980`) unless Copilot CLI should reach Neon | Open (action: Aditya) |
| G28 | A personal Neon API key (`napi_4fsp…`) was typed into a command and shared in chat during setup | It was never stored or used, but must be revoked in Neon → Account → API keys, and cleared from `~/.zsh_history` | Open (action: Aditya) |
| G29 | First import took several minutes (≈490 sequential requests India → Frankfurt) | Import rewritten as one atomic statement (2 round trips) and made safe to re-run until the Studio edits content; tested offline 9/9. The database region (eu-central-1) suits Jolene's audience in the Netherlands | Resolved |

## Milestone 3A · Studio: one complete editing journey (10 Dec 2026)

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D33 | How a publish reaches the public site | Aditya chose cached pages that refresh on publish. Home, `/blog`, `/blog/<slug>` and `/search-index.json` render from the published revisions in Neon; on Vercel they are ISR-cached and a publish/unpublish refreshes exactly those paths (every article, because each shows “More stories”). Status shown to the owner; a failed refresh offers “Refresh pages again”; a 10-minute cache expiry is the safety net. No fallback to JSON on a database error | Decided |
| D34 | Owner sign-in | Osman Studio pattern (single configured owner, generic failure message, throttling, guard on every page and write, HttpOnly SameSite=Lax cookie, 7-day session) with three changes: server-side sessions in Postgres instead of a JWT (real sign-out and expiry), throttling stored in Postgres instead of memory (works on serverless), scrypt hashes instead of bcrypt (no `$`, so `.env` files can’t mangle them) | Provisional |
| D35 | Publication dates | Stories created in the Studio get today’s date on first publish, so they lead the listings; the 29 imported stories stay undated in their editorial order (G6) even when re-published | Provisional |
| D36 | Story address | The `/blog/<slug>` address is fixed from the title when the draft is created (unique, readable); editing addresses and redirects arrive with 3B | Provisional |
| D37 | Photo blocks in the editor | Kept exactly (order can change) but their images can’t be swapped until the 3B media library | Provisional |
| D38 | Seed/import semantics | `src/content` is the migration input and is never overwritten. `db:push` is safe to re-run: it updates documents only while they are still as imported and never touches anything edited in the Studio | Decided |
| D39 | Local development and tests | `npm run studio:dev` and `npm run test:studio` use a private PGlite database on the machine, never Neon (even with Neon in `.env.local`); the Neon database is only touched by `db:migrate`, `db:push` and `db:verify` | Decided |
| D40 | Framework update | Astro 7.4 → 7.5 (needed by the Node adapter for local server mode); `@astrojs/vercel` 12 for production | Decided |
| D41 | Trusted hosts | `security.allowedDomains`: joleneprins.com, www, `*.vercel.app`, localhost. Writes from any other host are refused — add new custom domains there | Provisional |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G30 | Vercel-only behaviour not yet exercised: ISR refresh with the bypass token, Neon’s HTTP driver inside Vercel functions, and Vercel deployment protection on preview URLs (set “Protection Bypass for Automation” so refreshes reach the preview) | Provider checks deferred to the first staging deploy; simulated Vercel build verified (cached routes, Studio excluded, `/media` immutable) | Open (staging) |
| G31 | Neon schema 0002 (Studio tables) not yet applied to the production branch | `scripts/studio/handoff-3a.sh` runs `db:migrate` on the Mac (additive only) | Open (action: Aditya) |
| G32 | Owner account for Jolene | Run `npm run studio:owner` with Jolene’s email; add the three Studio variables in Vercel | Open (action: Aditya) |
| G33 | Local speed with server rendering: Home mobile 98 (LCP 2.3 s, CLS 0, TBT 0) on an uncompressed local Node server vs 100 / 1.8 s static | On Vercel the cached, compressed page should match the static numbers; re-measure on the preview URL (with G24) | Open |
| G34 | Studio covers stories only | Pages, gallery, media entries, coaching, navigation, uploads and AI suggestions are 3B | Planned (3B) |
| G35 | Studio browser check ran in headless Chrome in Claude’s workspace (desktop 1440 px and phone 390 px), not on the Mac | Aditya to try a draft and publish locally (`npm run studio:dev`) as the brief asks | Open (action: Aditya) |

## Milestone 3B · Full Studio, media library and AI suggestions (10 Dec 2026)

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D42 | All content from Neon at request time | Settings, author, pages, gallery, media entries and the image registry are read from their published revisions per request (cached per request, ISR on Vercel), like stories. `src/content` stays the seed input; every public page is server-rendered and cached | Decided |
| D43 | One form engine instead of hand-built editors | Each page has a short field list (`src/lib/studio/specs.ts`) with plain labels; the server merges only those fields, so ids, provenance, hero video files, brand/site URL, collection keys and the newsletter switch are never shown and never lost | Provisional |
| D44 | Gallery and press edited as one ordered list each | Saved and published together (one atomic statement); “Show on the site” hides an item without deleting it. Coaching keeps exactly 3 tiles; menu up to 8 items; contact up to 6 options | Provisional |
| D45 | Where uploaded image files live | Vercel Blob in production (`BLOB_READ_WRITE_TOKEN`), local folder in development/tests; always served through `/m/<asset>/<file>`, which only serves never-published uploads to the owner | Provisional |
| D46 | Upload rules | JPEG/PNG/WebP/AVIF (HEIC converted in the browser), ≥ 400 px on the short side, ≤ 4 MB after the Studio shrinks it (Vercel’s request limit is 4.5 MB); same AVIF/WebP/JPEG ladders as the build pipeline; alt text required before an image can go live | Provisional |
| D47 | Mobile crops | A focus point per image (click on the photo) becomes the CSS `object-position` everywhere it is shown; gallery uploads can be cropped to the partner photo’s shape, and a pair with mismatched shapes can’t be published | Provisional |
| D48 | Images go live with the content that uses them | A new upload is private until a page or story using it is published (same atomic statement). Alt text, credit, focus point or a replacement of an already-live image are published from the image page and refresh every page | Decided |
| D49 | Deleting images | Refused while any draft or live content uses the image (the page lists where); deleting removes the record and all its stored files | Decided |
| D50 | Home hero image | Replaceable; the windmill animation was made for the original gateway image, so a switch “Play the windmill animation” lets Jolene turn it off with a new image | Provisional |
| D51 | “Upload blogs” | Import from Word (.docx): headings, Quote styles, lists and footnotes are recognised; photos are chosen from the library afterwards (Pages users export to Word first) | Provisional |
| D52 | AI provider and limits | Anthropic Messages API, model `claude-sonnet-5-5` (configurable), one field per request, 30 s timeout, 20 suggestions/minute; answers must be valid JSON and keep every link, email and number or they are refused. The company Claude subscription does **not** cover API use — a separate API key and usage billing are needed | Open (decide by launch) |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G36 | A real AI model call was **not** tested (no API key, and api.anthropic.com is unreachable from Claude’s sandbox) | All acceptance used the labelled test adapter. After adding `ANTHROPIC_API_KEY`, try ✦ Suggest once on staging | Open (staging) |
| G37 | Vercel Blob storage not exercised (no store connected; sandbox can’t reach Vercel) | Uploads, serving and deletion were tested with the local store. Connect a Blob store, then upload, publish and delete one image on staging | Open (staging) |
| G38 | Costs to confirm before launch | Anthropic API (usage-based per suggestion — check current per-token prices), Vercel Blob storage/transfer beyond the plan allowance, Neon free-plan storage (asset records only; image files are not in the database) | Open (action: Aditya) |
| G39 | Image processing runs inside the Vercel function (sharp); large photos take a few seconds | `maxDuration` is 60 s; check one 4 MB upload on staging (Hobby plan limits apply) | Open (staging) |
| G40 | Upload size: phones’ originals are shrunk in the browser to fit Vercel’s 4.5 MB request limit (longest side ≤ 3200 px) | Fine for the web (largest variant is 2400 px); originals stay on Jolene’s phone | Accepted |
| G41 | Video slots (hero animation) can’t be uploaded in the Studio | Encoding video needs a separate pipeline; the animation can be switched off instead (D50) | Open (later phase) |
| G42 | Studio browser walkthrough ran in headless Chrome in Claude’s workspace (1440 px and 390 px), not on the Mac | Aditya to repeat the owner walkthrough on the Mac (`npm run studio:dev`) and on a phone after deploying | Open (action: Aditya) |
| G43 | Rate limits for AI and sign-in are per server instance / per database | Fine for one owner; revisit if more editors are added | Accepted |

## Phase 4 · Coaching bookings — Run 4A (11 Dec 2026)

Site integration: **done and verified locally**. Real-calendar verification (Run 4B): **blocked** — see G44.

### Decisions needed

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D53 | Scheduling provider | Calendly (the brief’s provisional choice; no existing scheduler for Jolene was known). One event type, inline embed + its hosted booking URL. Calendly handles availability, conflicts, confirmation, reminders, rescheduling and cancellation | Provisional — confirm Jolene has no other scheduler |
| D54 | Configuration | `BOOKING_ENABLED` + `BOOKING_EVENT_URL` per deployment, read at request time, validated (https, `calendly.com`, exactly `/<account>/<event>`, no query/fragment, not a one-off `/d/` link); off by default; separate from Studio content and AI | Decided |
| D55 | Which buttons book | Intake buttons whose target is still the default `/contact#coaching` go to `#book`; edited destinations and labels are kept; Organisations, My Story and Contact unchanged | Decided |
| D56 | Booking section | Below the closing text: “Book a free 30-minute introduction”, *Choose a time*, the hosted Calendly link, *Send an enquiry*, and a one-line Calendly cookie notice. No meeting format or location mentioned until Jolene confirms them | Provisional |
| D57 | Loading | Calendly’s script only after *Choose a time*; space reserved and sized from Calendly’s height message; full width on phones (Calendly needs ≥ 320 px); failure → message with the hosted link and enquiry | Decided |
| D58 | Previews and confirmation | Studio previews show a placeholder (no calendar, no booking possible). The site never says a booking is confirmed — Calendly’s screen and emails are the confirmation | Decided |

### Gaps

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G44 | **Run 4B blocked.** Missing: (1) Jolene’s Calendly account (owner, plan) or confirmation she uses another scheduler; (2) her calendar connected in Calendly through Calendly’s own sign-in screen, and which calendars count as busy and receive new events; (3) the intake event type (30 min, free, one-to-one, `Europe/Amsterdam`, weekly hours, exceptions, minimum notice, buffers, booking window) and a **separate test event type**; (4) Jolene’s choice of meeting format (online / in person in Amsterdam / choice) and meeting details; (5) an authorised test recipient inbox; (6) Jolene’s approval to create test bookings and one test busy hold on her calendar; (7) a private preview deployment (Vercel project, G25) with Preview-only booking variables — or permission to run the test locally; (8) network: Claude’s sandbox cannot reach calendly.com, so the live journey runs in Aditya’s browser | 4B can start as soon as 1–6 exist | Open (blocked) |
| G45 | Cookies and privacy (Phase 6) | Calendly’s embed sets its own cookies; keep Calendly’s cookie notice on (not hidden), mention Calendly in the site privacy notice, and decide on a consent banner before production | Open (Phase 6) |
| G46 | Plan features unconfirmed | Inline embed, reminder emails/workflows, branding removal and calendar count depend on the Calendly plan — confirm on Jolene’s account before promising them | Open |
| G47 | Booking copy | Mentions no format or location; update once Jolene confirms (online / Amsterdam) | Open |
| G48 | DST and time-zone display | Calendly shows times in the visitor’s zone; verify Amsterdam ↔ Asia/Kolkata and a date near the 29 Mar 2027 clock change in 4B | Open (4B) |

### Update 11 Dec 2026 · Apple account and Apple Calendar

| ID | Item | What the build does now | Status |
| --- | --- | --- | --- |
| D59 | Apple Calendar support | Calendly no longer accepts new iCloud Calendar connections (since 20 Aug 2024, per Calendly’s help centre). The site therefore supports **Cal.com** as a second provider: it connects Apple iCloud Calendar with an Apple ID + app-specific password, and has a documented inline embed. The event URL picks the provider (`cal.com/…` or `calendly.com/…`); one provider per deployment, same section, same routing, same fallbacks | Decided — Cal.com recommended if Jolene keeps her calendar in Apple Calendar |
| D60 | Apple credentials | Jolene enters her Apple ID and an app-specific password in Cal.com’s own settings; nothing Apple-related is stored or seen by this site or by us. The app-specific password can be revoked at appleid.apple.com | Decided |

| ID | Gap | Impact / next step | Status |
| --- | --- | --- | --- |
| G49 | Which provider and calendar Jolene uses | If her calendar is Apple (iCloud): Cal.com account + Apple Calendar connected (two-factor on, app-specific password). If Google/Outlook: either provider. Run 4B needs this answer first (adds to G44) | Open (action: Jolene) |
| G50 | Cal.com plan features | Confirm on her account: inline embed on her plan, reminder emails/workflows, branding, and that confirmations include a calendar invite that opens in Apple Calendar on iPhone/Mac (check in 4B) | Open (4B) |
| G51 | “Sign in with Apple” for her provider account | Not needed for the calendar connection; whether Cal.com offers Apple sign-in was not verified — she can register with her iCloud email address | Info |

