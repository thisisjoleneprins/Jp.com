# Foundation review notes (F1–F4) — internal

## Source conflicts and editorial decisions for Jolene

1. **Coaching section heading.** The final copy has two headings: “Coaching for Individuals, Groups and Organisations” (developer notes) and “Coaching for Individuals, Teams and Schools” (numbered section 3, also in the Keynote redesign). Neither matches the written tiles (Companies & Organisations, Individuals, Artists & Creatives); the notes also name “Groups & Workshops”. **Provisional:** “Coaching for Individuals, Teams and Schools” with the three fully written tiles. Copy was not spliced. Needs a decision.
2. **Coaching page headline.** Final Pages copy: “What You Don't See Drives What You Do.” Keynote mock-up: “Better Communication Starts Between People”. Final copy used.
3. **Coaching intro** says “Today I help individuals, teams and schools…”, which also mentions schools. No schools tile exists.
4. **Individuals tile, Read more:** two sentences are repeated verbatim in the source (“The better I understood myself…” and “You can understand a pattern perfectly…”). Published verbatim for review; please choose one version of each.
5. **Artists tile:** “stunning things.Sometimes” → inserted the missing space. This is the only change made to the wording.
6. **Former series names.** The article author bio, My Story and the blog intro still name “Beyond the Saree” and “Beyond Wooden Shoes”. Public category labels use Beyond Two Worlds and Beyond the Work. Please confirm the wording.
7. **Blog page headline:** `03. Blog desktop/Text/Headline /` is empty. Using “Thoughts Unleashed” from the blog design export as a provisional headline.
8. **Story titles:** “HORN PLEASE!” (all caps in the Pages title line) is set as “Horn Please!”, following the article design export. The Valentine subtitle keeps its quotation marks as written.
9. **Contact emails** (coaching@ and info@joleneprins.com) are taken from the final contact copy. Confirm that both inboxes exist before launch.
10. **Home quote effect** (“same effect as the THEY website”) is not implemented. The effect needs to be specified.
11. **Gallery intro** “Same scene, different shores, shared emotions” (`08. Gallery/Text`) is not used. Home final copy gives only the title.
12. **Image choices to confirm:** My Story portrait (DSC_2244), coaching tiles (DSC_0868, DSC_0777, DSC_1137) and the author portrait (a crop of DSC_0807 from the coaching shoot).

## Unavailable or unverified sources

- The WordPress video of Jolene in the lehenga has not been located. The brief authorises the photo fallback.
- No clean foreground layer exists for the windmill-through-gateway hero. The composite `4.jpg` is used as the poster and reduced-motion still, and the windmill clip plays over it. **The moving gateway overlay is unfinished.**
- Helvetica Now webfont files are not in the sources. The site falls back to Helvetica Neue / Helvetica / Arial. Playfair Display 700 is self-hosted through @fontsource (OFL).
- There is no logo file. The JP monogram and wordmark are set in live text.
- Story dates and image captions have no evidence, so they are omitted. Main-image credits for both stories are unknown and also omitted.
- Media: Alfrik could not be fetched to verify it. It and the other overview entries are not published.

## What was tested (4 Dec 2026)

- `npm run build`: 9 pages plus `/search-index.json`, no errors. `npm run check`: 0 errors, 0 warnings, 0 hints. 24 assets with files and alt text verified. A clean copy without `_work/` or iCloud runs `npm ci && npm run build && npm run check` successfully.
- Browser: headless Chrome (Playwright) against the built `dist/` served statically, at 1440×900 and 390×844 (touch, mobile). The Mac's built-in browser cannot reach the Linux build sandbox, so the review used headless Chrome rather than an interactive browser.
- No horizontal overflow on any route at either width. No JavaScript errors.
- 37/37 interaction checks pass:
  - Home → Blog → search → article: “goatherd” returns only *Horn Please!*, “atrophy” returns only *The Heart of Valentine’s Day*, and “zzqxv” shows the zero-results state. Clear search restores the list. Collection filters work and combine with the query (“delhi” returns 0 in Beyond the Work and 1 in Beyond Two Worlds). The URL query restores the state.
  - Home → Coaching → Contact: the hero CTA works. Read more/Read less works by mouse and keyboard. The tile CTA lands on `/contact#organisations`.
  - Gallery: India is shown first. Mouse hover reveals the Netherlands and mouse-out returns to India. A click locks the state and sets `aria-pressed`. Enter and Space toggle it. The focus outline is visible. On touch, a tap toggles and a second tap returns.
  - Hero: Read more/Read less works. The video plays and the Pause motion button pauses it. With reduced motion the video never loads, the composite still shows, and transitions are about 0.
  - The mobile menu opens and navigates. All 68 internal links and image URLs return 200.
- Visual comparison with the exports (Home, Horn Please article): the structure, scale, crops and article layout match, including the title overlapping the portrait, the reading column, the paired figure, the sand author panel and “More stories”.

## Visible deviations from the exports

- Header: the brand is live text, and the menu follows the guide (16px bold uppercase). The exports render it a little smaller.
- Hero: the windmill clip replaces the gateway composite once it plays (see above).
- Home blog slider: the meta row has no date, because there is no evidence for one.
- Quote image: shown in full colour. The old export desaturates it.
- Gallery: three equal 3:2 tiles with a country chip and an image credit, instead of the old mixed mosaic. The country tabs and the “See full gallery” button are removed, as instructed.
- Articles: tags, share icons, the comment form and the date are omitted. The author photo is a stand-in.
- Footer: no social icons, newsletter form or policy links until real targets exist. The newsletter line is shown without a form.
- Media: there are no type tabs (All/Articles/…) while only two entries exist. Covers are labelled as issue covers, and each issue is linked separately from the article.
- The site sets `noindex` on every page for the draft. Remove it at launch (milestone 6).

## Deferred work

- **2A:** import the remaining English stories (`scripts/import_story.py` plus proofing) and finish the gallery pairs (verify each pair). Bench needs a re-check. Verify the remaining press entries. Resolve the conflicts above. Build the hero gateway overlay if a layer can be sourced. Settle the quote effect.
- **2B:** run search over the full corpus (the current index is static and regenerated per build; it needs freshness after Studio edits).
- **3A/3B:** build the Studio behind `src/lib/content.ts` with the same schemas (`src/lib/schema.ts`). Gallery pairing, tiles, media, navigation and footer are already data-driven.
- **4:** live booking for the free 30-minute introduction. All intake CTAs point to `/contact#coaching` until then.
- **5A/5B:** the newsletter form appears in the footer only once subscription works (`footer.newsletterEnabled`).
- **6:** domain, redirects for old WordPress URLs, sitemap, remove `noindex`, and policy pages.


---

# Phase 2 · Content and search review (4 Dec 2026)

## Fresh verification (this phase)

- `npm run check`: 0 errors / 0 warnings / 0 hints; 180 assets checked, 0 problems. `npm run build`: 36 pages + `/search-index.json`.
- **Import proof**: all 27 new stories PASS word-for-word against Pages (and against Word where a copy exists: wording identical in all 23). Rendered article text compared with story JSON for all 29 stories (title, subtitle, paragraphs, headings, pull quotes, image load) — 29/29 match.
- **Templates**: no title word breaks at 390 / 768 / 1440 (all 29); no horizontal overflow on any route at 1440×900 or 390×844.
- **Gallery** (22 pairs): India first, hover reveals the matching Netherlands file, mouse-out returns, click/Enter/Space toggle `aria-pressed` + live text, touch tap/re-tap — 22/22 at both widths.
- **Hero (G1)**: framed windmill plays, gateway moves in after 1.2 s (opacity 1 at 5 s), Pause motion works; reduced motion keeps the composite and never loads the clip — desktop and phone.
- **Search** (27/27): slug sets identical across published JSON, search index, generated routes, blog cards and card links (29 each); held stories return 404 and are absent from index/cards; draft media absent from /media. Title (“Pushkar” 1), title phrase (2), body-only phrases (“fragrance sticks” 1, “Landour Language School” 2), “daughter” per collection (BTW 10, BtW 2, all 12), diacritics/case (“CAFÉS” 1), apostrophe variant (“isn't” 10), zero results, clear, back/forward through filter states, reopening a filtered URL, back from an opened article, keyboard search and filter, phone wrapping — expected counts derived from the story text, not hard-coded.
- **Freshness** (isolated copy, working files untouched): a probe word added to *Eavesdropping* appeared in its route and the index after rebuild; setting it to draft removed the route, the index entry (28), its blog card and its Home slide.
- **Press link**: Media links open in a new tab at the verified URLs; the sandbox browser cannot load external sites, so destinations were verified by web fetch today.
- **Fixed during review**: Mac slider scroll trap (Aditya’s report); mid-word title breaks on phone; long titles stacking in the portrait-overlap layout; Chrome auto-hyphenation in display type; small pull-quote type; “©” in Dreamstime credits; back/forward now steps through filter states (pushState on discrete actions).

## Inherited from the foundation (not re-claimed)

- The foundation’s 37-check walkthrough was re-run: 34 pass; the 3 failures are its hard-coded two-story expectations (“clear restores 2 stories”, “Beyond the Work shows only Valentine”, “delhi in BTW → only Horn Please”), superseded by the derived-expectation search suite above.
- The overflow detector flags the hero gateway layer while it is scaled mid-animation; it is inside a clipped container and page scrollWidth equals the viewport (no real overflow).

## Visual comparison with exports

Home (expanded slider, gallery mosaic in the export’s mixed-width style), blog index (29 cards, long titles wrap, feature card first), a long article (*How a Simple Habit…*: long-title layout beside the portrait, paired figure with credits), and Media (5 entries; issue covers labelled, issues linked separately) were reviewed at 1440 and 390. Deviations: no blog-index feature card every sixth row; Media type tabs omitted; outlet-name tiles where no image was supplied.

## Speed, image quality, Git and Neon (4 Dec 2026)

- Media pipeline rebuilt: AVIF/WebP width ladders + one JPEG, sRGB with profiles stripped, content-hashed names, dominant-colour placeholders. A CMYK press cover had produced a 1.85 MB AVIF; colour management brought it to 21 KB. AVIF is dropped where it would be heavier than WebP.
- Hero: still image and Playfair font preloaded (CLS 0.059 → 0); clip chosen by screen size, started after load + idle, skipped on Save-Data / 2G / 3G / reduced motion.
- Gallery: Netherlands images load on approach (IntersectionObserver after load) or on hover/focus/touch, not with the page.
- Lighthouse (sandbox, median of 3, gzip): Home mobile 88 → 100 (LCP 3.9 → 1.8 s, 4.17 → 1.43 MB), Home desktop 93 → 100, Blog 97 → 100, Article 100 → 100 at half the bytes, Media 100.
- Regression: gallery 22/22 (mouse, keyboard, touch), hero motion / pause / reduced motion, search 27/27, titles unbroken, no overflow, no console errors, every page 200; `npm run check` 0 problems (180 assets, 1,666 files).
- Neon foundation: migration `0001_content.sql`, `scripts/db/` (client, migrate, push, pull, round-trip test). `npm run db:test` 8/8 on PGlite: idempotent migrations; 245 documents imported; re-import refused; all 243 published documents round-trip unchanged; 2 drafts held back; unpublish removes the story file; publishing a draft edit reaches the snapshot; slug constraint enforced. A full `npm run build` with a database-backed pull produces byte-identical content files apart from the two held drafts.
- Deferred: live Neon test (G22), deploy hook + owner login (3A), media off the repo (G19 / D28).

## Milestone 3A · Studio (10 Dec 2026)

- Baseline before migration: 245 documents (29 stories published, 22 gallery pairs, 7 media entries of which 2 drafts, 5 pages, settings, author, 180 assets). Seed run twice on a fresh database: identical counts, published slug sets and draft sets; the second run changed 0 documents.
- `npm run test:studio` (built Node server, throwaway database): **75/75**. Covers owner access (5 Studio pages redirect, 5 API calls → 401 logged out, cross-site posts refused, wrong password → generic message, throttling, cookie flags, no secrets in responses), draft privacy (story URL 404, absent from home/blog/search), preview with the article renderer, stale publish → 409, publish (URL, search, blog listing with the right collection, home, “More stories” on other articles), edit-while-live (public keeps the old text, preview shows the new), republish (old text gone everywhere), two competing saves (first wins, second 409, nothing overwritten), invalid input (collection, image, block type, title, version, unknown/malformed id), unpublish (route, cards, related links, search), sign-out, expired session, restart (draft, status and session persist), seed re-run keeping owner edits, clean-up back to the baseline.
- Search freshness: locally the index reflects a publish immediately (next request). On Vercel the publish call refreshes the cached index before it reports success.
- Browser walkthrough (headless Chrome, 1440 px and 390 px): 17/17 — sign-in error, list, new draft, block editing, image library, save, preview tab, publish, public article, blog search, “changes not yet live”, unpublish, session-ended message keeps the text, no horizontal overflow on phone (Studio editor, home, blog, article). Console: only the expected 404/401 from those steps.
- Simulated Vercel build: ISR for `/`, `/blog`, `/blog/<slug>`, `/search-index.json`; all `/studio` and `/api/studio` routes excluded; `/media` and `/_astro` immutable.
- Lighthouse, Home mobile on the local Node server (no compression): 98, LCP 2.3 s, CLS 0, TBT 0 (G33).
- Deferred to staging (G30): ISR refresh on Vercel, Neon HTTP driver in Vercel functions, preview-deployment protection.

## Milestone 3B · Full Studio (10 Dec 2026)

- Data layer: every public page now reads published content from the database per request (one query per kind per request); the 3A journey still passes 75/75 and the seed/import check 9/9 on the new layer.
- `npm run test:3b` (built Node server, throwaway database and media folder, AI test adapter): **100/100**. Baseline (all public routes 200, coaching tiles and contact emails rendered from the database, 22 gallery pairs in order) · owner-only access for 10 new Studio pages and 11 new API calls · homepage image: upload → private file (404 to visitors) → draft preview → publish refused without alt text → alt/credit/focus → published with the page, file public and immutable, focus applied · coaching tile title/intro/expanded text (ids, buttons preserved; tile count fixed) · gallery: reorder, public order unchanged until publish, credits retained, hide a pair, mismatched shapes refused, “match the shape” crop, paired image replaced · media entry title and issue link (held entries stay off) · new blog from Word with heading/quote recognised, main image and photo pair, search and listing · AI: labelled suggestion, asking changes nothing, accepted suggestion published, second suggestion discarded, a suggestion that drops a link refused · menu order/labels, footer, author bio on articles (brand, site URL, collection keys preserved) · stale saves (409), invalid email saved-but-flagged and publish refused, unknown image and wrong types refused, fake and tiny uploads refused, failed replacement keeps the original, delete refused while live (with where-used), unused upload deleted with its files · restart: edits, files and session persist.
- Browser walkthrough (headless Chrome, 1440 px and 390 px): **35/35**, 0 console errors — upload in the library dialog, preview tab, publish, AI accept (labelled) and discard, gallery reorder, press edit, Word import with a photo pair, focus point with crop previews, an edit made on a phone, and all seven public routes with no horizontal overflow on desktop and phone.
- Speed (local Node server, no compression): Home mobile 98, LCP 2.3 s, CLS 0, TBT 0, server response 20 ms — unchanged from 3A.
- Simulated Vercel build: 9 public routes cached (ISR); `/studio`, `/api`, previews and `/m` excluded; functions on Node 22 with 60 s max duration; `/media` immutable.
- Deferred to staging: real AI call (G36), Vercel Blob (G37), sharp inside Vercel functions (G39), ISR refresh (G30).

### Owner walkthrough (plain English, for Jolene)

1. Go to `/studio` and sign in. The overview shows each area and anything that isn’t live yet.
2. **Change a photo:** open the page (e.g. Pages → Home), press *Change* under the image, upload a photo, describe it, press *Upload*. Press *Preview* to see it, then *Publish*.
3. **Keep the subject in view on phones:** Images → click the photo → click the important part of the picture → *Publish*.
4. **Edit text:** type in any field. Want help? Press **✦ Suggest**, pick “Shorten this” (or write your own instruction), then *Use suggestion* or *Discard*. Nothing is saved until you press *Save draft* or *Publish*.
5. **Gallery:** open a pair, use *Move up / Move down*, untick *Show on the site* to hide one, then *Publish gallery*.
6. **New story:** Stories → New story → write it, or *Import from Word*. Add photos with *Photos*, choose a main image, write a short excerpt, *Publish*.
7. **Take something offline:** Unpublish a story, or untick *Show on the site* for a gallery pair or press item and publish.

## Phase 4 · Coaching bookings (11 Dec 2026)

**Site integration (Run 4A): verified locally.** Provider Calendly (provisional). Baseline before Phase 4: 3B work uncommitted in the working tree (preserved).

| Check | Result |
| --- | --- |
| Configuration absent, disabled, missing URL, 5 invalid URLs (http, other host, account page, query, one-off link, injection) | Coaching and Contact render; all intake CTAs → `/contact#coaching`; no booking section, no scheduler URL or script (`npm run test:4a`) |
| Valid test event (`https://calendly.com/jp-test-account/intro-30`, never fetched) | Individuals, Artists & Creatives, closing → `#book`; Organisations → `/contact#organisations`; Studio-edited custom target (`/my-story`) and edited label kept — in preview and after publishing; booking off again restores contact CTAs |
| Initial load and navigation | 0 scheduler requests on Home, My Story, Blog, an article, Contact, Media and on Coaching before activation; Studio preview: placeholder only, 0 requests |
| Activation / blocked script | Enter on *Choose a time* loads the script and event; region and frame named “Booking calendar (Calendly)”; 820 px reserved from the provider’s height message; blocked script → message with hosted link + enquiry and *Try again*; hosted link opens the event page without the script; no confirmation wording on the site |
| Desktop 1440 px and phone 390 px | Keyboard reachable, focus moves to the section, no horizontal overflow; scheduler 390 px wide on the phone (edge to edge) |
| Existing features | `npm run check` 0 errors, 0 problems · `npm run build` ok · `test:3b` 100/100 · `test:studio` 75/75 · `db:test` 9/9 · `/blog` and `/search-index.json` (29 stories) ok · Vercel build: `/coaching` still ISR-cached |

Totals: `test:4a` 61/61, `test:4a:browser` 18/18 (Chrome, intercepted fixture in the test file only).

**Real-calendar verification (Run 4B): not started — blocked** (decisions-and-gaps G44 lists exactly what is needed).

### Owner walkthrough (Calendly, for Jolene)

- **Available hours:** Calendly → *Availability* → set your weekly hours (and time zone `Europe/Amsterdam`) for the intake event.
- **Block a day:** Calendly → *Availability* → *Date-specific hours* → choose the day → mark it unavailable. Busy events in your connected calendar block times automatically.
- **Manage a booking:** Calendly → *Meetings* (scheduled events) → open the booking → reschedule or cancel; the invitee gets Calendly’s email. Invitees can also use the links in their confirmation email.
- **Turn booking off on the site:** ask Aditya to set `BOOKING_ENABLED=false` and redeploy — the Coaching buttons go back to the contact page.

### Update 11 Dec 2026 · Apple Calendar (Cal.com)

- Cal.com added as a second provider for Apple accounts (Calendly can’t connect new iCloud calendars). Same section, routing and fallbacks; the embed loads Cal.com’s documented snippet only after *Choose a time*.
- `npm run test:4a`: **93/93** (adds valid Cal.com personal and team events, four invalid Cal.com URLs, Studio status “on (Cal.com)”, preview placeholder). `npm run test:4a:browser`: **24/24** (adds Cal.com activation by keyboard with the frame named inside its shadow DOM, blocked script, phone 390 px). Re-run: `test:3b` 100/100, `test:studio` 75/75, `db:test` 9/9, `check` 0 errors.
- Real Apple/iCloud calendar not tested (no account; G44, G49).

**Owner walkthrough (Cal.com):** *Availability* → set weekly hours and time zone `Europe/Amsterdam`; *Date overrides* → pick a day → mark unavailable to block it; busy events in the connected Apple Calendar block times automatically. *Bookings* → *Upcoming* → open a booking to reschedule or cancel (the invitee gets Cal.com’s email). To connect or change the Apple Calendar: *Settings → Calendars*.

