# Jolene Prins · Phase 2 Claude Code brief

## Assignment

Work in `/Users/adityavats/Jp.com`. Continue the existing Astro site. Deliver the complete verifiable English archive, homepage gallery, Media coverage and working archive search in the local review build. Use the approved ₹1.5 lakh foundation brief for product scope. This phase concerns what visitors can read and find. Studio, AI editing, calendar booking, newsletter delivery and production deployment have their own later milestones.

Read `JP_WEBSITE_FOUNDATION.md`, `docs/source-map.md`, `docs/review-notes.md` and `docs/decisions-and-gaps.md` first. The source root is `/Users/adityavats/Library/Mobile Documents/com~apple~CloudDocs/JP Website`. Page assets live under `Website pages/Website pages` inside that root. Preserve the source tree. Run the local app from the project directory and use portable derived assets for the website.

## Starting point

Two story JSON files already exist: Horn Please! and The Heart of Valentine’s Day. The homepage has Gate, Police and Cow gallery pairs. Media includes The Enterprise World and CIO Views. The JSON search endpoint, blog filters, article template, asset pipeline and shared content access layer already exist. The foundation review reports 37 passing interactions at two widths. Recheck relevant behaviour against the current files. Preserve existing IDs, public URLs, interactions and edits.

Execute the four passes in order. Continue automatically after each verified batch. Record an unresolved item and continue with the rest if a source is missing or contradictory. A useful partial archive has an exact list of exceptions.

### 1 · Inventory and prove the import on a small batch

- Inventory the English material under `04. Blog Article/Blogs Beyond Two Worlds/Blogs BTS`, `Blogs BWS` within the same collection folder, and `04. Blog Article/Blogs Beyond The Work`. Include unnumbered article folders where evidence supports a story. A folder count is not an article count. Exclude banner folders, archived versions, Dutch translations and repeated Word/Pages copies. Compare titles and text before merging similarly named stories.
- Extend the internal source map with one row per distinct story, recording collection, English source, asset folder, canonical slug and status. Record why each held item is held. Account for the two existing stories without reimporting them.
- Read `scripts/import_story.py` before batch use. It currently picks the first sufficiently long text storage, guesses headings, marks output published and writes directly to the target slug. Stage imports first, prevent accidental replacement of an existing story, and promote only after proofing. Use a verified Word source where appropriate. Retain the original wording and paragraphs.
- Pick one new story from each collection. Compare each rendered article to its source, including title, opening and closing paragraphs, section headings, quotations, images and credits. Confirm that quote blocks, headings or trailing paragraphs are not lost during extraction. Correct the importer if the same error could affect other stories.

### 2 · Complete the archive

- Process the remaining stories in batches of up to five. Use the existing schemas, asset manifest and templates. Match card crops, banners and in-article images to the story’s own asset folder. Use the supplied resized versions where they match. Preserve recorded credits. Keep dates, titles and captions evidence-based. Never substitute a filesystem date for a publication date.
- Check every imported story against its English source. Where Word and Pages differ materially and neither is marked final, log the difference and hold the item. Repeat the pilot’s visual checks on at least one article per batch, including examples with long titles and multiple images. Run content validation after each batch.
- Verify coverage: unique English candidates = published + held, with duplicates/translations accounted for separately. Confirm every published slug resolves from a blog card. Preserve a sensible and stable order for undated stories.

### 3 · Complete the gallery and Media page, then review visual fidelity

- Inventory the active `08. Gallery/Resized Gallery images` subjects. Compare each resized file to its country-labelled original. Numeric suffixes are unreliable. Recheck Bench explicitly. Keep a ledger of subject, India source, Netherlands source and decision. Exclude unrelated directories such as Prysm. Verify that India appears first and that touch, keyboard and hover reveal the correct counterpart.
- Use `05. Media/Publication overview/Media Overview Jolene.pages` to reconcile coverage against the two existing entries. Check outlet, article title, destination and any supplied cover against the outlet or primary source. Distinguish magazine editions from articles. Keep inaccessible or ambiguous destinations in the internal ledger with the evidence available. Never expose interview prep or invent missing dates.
- Compare the expanded homepage, blog index, a long article and Media page against the relevant exports under `Design/Website Exports` at desktop and phone widths. Check what happens when there are many cards, long headings or mixed image proportions. Keep the November brief's overrides, including the homepage-only gallery.
- Revisit hero gap G1 separately. If a credible gateway layer can be recovered or accurately derived from the supplied composite, compare the moving result to the still on desktop and mobile; retain the still for reduced motion. If it cannot, keep the current fallback and report exactly what is missing. The authorised photograph remains the fallback for the separate lehenga clip. Keep unresolved Coaching wording, typography, author portrait and quote-effect decisions in the existing log until evidence or owner feedback resolves them.

### 4 · Verify search and deliver the review build

- Use `src/lib/content.ts`, `src/pages/search-index.json.ts` and the existing blog UI. Compare published slug sets across the source data, generated index and generated article routes. Confirm held/draft articles are absent from all three public surfaces (cards, search and routes).
- Test a title, a body-only phrase, a query with each collection filter, zero results, clearing filters, browser back/forward and reopening a filtered URL. Existing test words may match multiple stories in the larger corpus. Derive expected matches from actual text. Check result counts, keyboard use and mobile wrapping.
- In an isolated temporary copy, edit one story and rebuild, then change it to draft and rebuild. Confirm the edit appears and unpublishing removes the result and generated route. Keep test changes out of the working content. Dynamic freshness after a future Studio publish is part of the Studio integration.
- Run `npm run check` and `npm run build`. Serve the actual build and inspect at 1440×900 and 390×844. Walk Home → Blog → search → article, check the gallery with touch and keyboard, and open a verified press link. Record failures and fix regressions. Keep draft noindex and the existing coaching contact fallback.

## Handoff and stopping point

Update the existing source map and decision log. Report published and held counts by collection, verified and held gallery pairs and press entries, source-backed changes, any remaining client decisions, commands and actual results, and how to open the local preview. Give several representative URLs or search terms for Aditya to try. Distinguish fresh verification from checks inherited from the foundation. Finish after this review build. The next assignment is Studio persistence and owner access (3A), followed by editing and AI (3B).
