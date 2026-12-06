# Jolene Prins website · Claude Code foundation brief

## Start here

Build the first working draft of joleneprins.com in `/Users/adityavats/Jp.com`. The approved ₹1,50,000 package includes the public website, blog search, coaching bookings, an owner Studio with AI-assisted editing across pages, and newsletters. The price is project context and belongs nowhere in the public UI.

**Execute F1 through F4 below in this run.** Deliver a locally runnable, navigable first draft with real content and one working editorial journey. Use the later milestones to make architecture decisions now. Leave production accounts, DNS, sending, bookings and deployment for their respective milestones. A plan, wireframe or gallery of screenshots alone will not satisfy this assignment.

## Read the sources on this Mac

Asset root (read only): `/Users/adityavats/Library/Mobile Documents/com~apple~CloudDocs/JP Website`. Code and derived web assets belong in the project directory above. The two nested directories both named `Website pages` are intentional. Some names contain a trailing space. Use filesystem discovery rather than trimming or guessing names.

| Location relative to asset root | Use |
| --- | --- |
| Root Pages document beginning `DEVELOPER BRIEFING` | Read the full document and embedded examples. It explains the differences from WordPress. |
| `Design/Styleguide/Unknown.pdf` | Actual Quick Style Guide. The similarly named internet shortcut is secondary. |
| `Design/Styleguide/2. Jolene Prins Website Desktop_Interactive Elements Guide.pdf` | Navigation, hover and selected states, arrows, links, buttons, fields and checkboxes. |
| `Design/Website Exports/PDF` and `Design/Website Exports/JPG` | Desktop compositions for Home, My Story, blog index, article, contact and media. The JPG folder also contains PNGs and PDFs. Review rendered pages as well as extracted text. |
| `Design/Additional pages to create` | Filled Media example. Old exports and files marked “Don't use” also exist here. Presence in a design export does not establish scope. |
| `Website pages/Website pages` | Active numbered page folders described below. |
| `Website pages/Images Blogs_resized` | Prepared article crops. Match each crop to its article using its page folder and the actual image. |

Under the numbered page root:

- **01. Home** holds the November final landing copy under the folder named `Text `. Under `Images/Landing page image`, `iStock-467572222.mp4` is the moving windmill (19.52 s, 1280 × 720). `4.jpg` is the composite still showing the windmill through the Indian gateway. For the separate quote section, use `Images/Quote wooden shoes Image/DSC_2652_JPEG - 2048px para uso web.jpg`. The WordPress clip of Jolene in a lehenga has not been located. The brief authorises this photo fallback.
- **02. About** holds the My Story final November copy under `Text/Text`, the main portrait and additional images. **11. About the author text** holds a separate final short bio for article pages.
- **03. Blog desktop** holds the index design, headline, intro and main image. **04. Blog Article** holds the article design, banners, article text and images. Within `Blogs Beyond Two Worlds`, both `Blogs BTS` and `Blogs BWS` contribute to the same public collection. `Blogs Beyond The Work` is the second collection. Some stories have English and Dutch copies and duplicate Pages/Word versions. Publish English once.
- **05. Media** holds `Publication overview/Media Overview Jolene.pages`, a profile PDF, introductions and outlet-specific interviews. Use the publication overview to match outlets, titles, images and outbound links. Interview preparation and internal notes are source material only.
- **08. Gallery** holds country-paired subjects. Start with `Resized Gallery images` directly in this folder. For example, `Bench` contains `20.jpg` and `20a.jpg`. Inspect the photos against the originals to establish country order. An unrelated Prysm project is nested in another gallery branch. Exclude it.
- **08. My Services** holds the current Coaching page. Read `Text/Service Page_Nov 2026_Final.pages`, `Design/Redesign Service page Nov2026.key`, its companion screenshot, and inspect `Images/Main image/3679.jpg`.
- **09. Contact** (folder name ends in a space) holds the contact design and `Get in touch_nov 2026_Final.pages`.

**Source decisions.** Use this approved scope for features, the developer brief for structural changes, final November copy for wording, and current page designs for layout. Preserve Jolene’s English wording, paragraph breaks and credits. Keep instructions such as “Note to Developer” out of the UI. Skip “Previous”, “Unselected”, “Don't use”, “DONT USE”, document previews, layered working files and duplicates when importing. Never copy the whole iCloud tree to public storage. If a Pages or Keynote file is a macOS package, inspect or export a temporary readable copy. A package preview may show only its first page. If a source is unavailable, record the exact path, continue independent work and keep the affected content unpublished.

## What the website should feel like

Recreate the editorial design of the old site with the changes below. The desktop references use oversized, sentence-case headlines, broad photographic sections, deliberate whitespace, strong shifts in scale, and a dark footer. Read the Home, Blog and Article exports side by side before creating components. Their image crops, headline placement and text widths define the visual identity.

- Start with the guide’s near-black `#140404` and white `#FFFFFF`. Sample accent colours and interaction states from the guide rather than guessing. Match the role of the accent even where old tabs have been removed.
- Playfair Display Bold is the display serif. The guide specifies 140 px for large display and 120 px for longer headlines at 110% line height. Helvetica Now handles sans-serif headings, controls and body. Body sizes are 18/26, 16/24 and 14/21 px. Menu text is 16 px bold uppercase. Buttons and tags are 14/18 px bold uppercase. Assign styles by role using the relevant mockup. If the licensed webfont files are unavailable, use an explicit Helvetica/Arial fallback and record the substitution.
- Scale type fluidly for smaller widths. Stack sections in reading order, maintain the photographic focal point, and allow long titles to wrap. Carry hover affordances over to keyboard focus and touch. Respect reduced motion. Compare the implementation with the rendered exports, not just their text.
- Public navigation should expose My Story, Blog, Coaching, Media and Contact, with the brand linking home. Use responsive HTML and live text. Omit the old language flags, Quick Picks, standalone Gallery, country-specific service routes and old Team template.

## Page behaviour and copy

| Surface | Requirement |
| --- | --- |
| Home | Open with “Change the Lens, Change the Story”, the sourced intro, Read more, and “Discover my coaching”. Use the windmill motion and the gateway reference. The still is a flattened composition: if a clean foreground layer cannot be sourced or derived accurately, use the composite as the first-draft poster and log the moving overlay as unfinished. Follow the final copy and mockup for the transition “Written through my lens. Read through yours.”, blog preview, saree/wooden-shoes photograph and quotation, and gallery titled “What You See Depends on Where You Stand.” |
| Gallery on Home | Show the India image first, reveal the matching Netherlands subject on hover, and support tap and keyboard toggle. Give the pair an accessible name and state. Use the same crop region for both. Remove the former gallery-page link and country tabs. |
| My Story and articles | Use the full My Story copy on its own page. Use the short author text on articles. The author copy still names the former series. Flag the wording for editorial confirmation while keeping the published category labels current. |
| Blog | Two public collections: Beyond Two Worlds and Beyond the Work. Use a consistent index card and article template with source-backed title, excerpt, main image, body, image credit and author. Dates and captions need evidence. Omit unavailable optional metadata. |
| Coaching | Navigation says Coaching. Use one page, three tiles and inline Read more/Read less. Final tile copy names Companies & Organisations, Individuals and Artists & Creatives. Earlier notes name Groups & Workshops, and section headings also conflict. Use the fully written tile set provisionally and list the heading and audience decisions in the review notes. Do not splice contradictory copy together. Visitors will ultimately book a free 30-minute introduction here. |
| Media | Follow the filled Media design. Link verified publication entries to their original articles, with outlet, title and supplied image where available. Distinguish a publication article from a full magazine issue. |
| Contact and footer | Use the November contact copy and enquiry options. Keep the footer’s “New stories, straight to your inbox.” Only show actionable forms once they can complete the promised action. Avoid guessed email addresses, social links, policy text or booking links. |

## This run · four small, verifiable tasks

### F1 · Reconcile the source set

Inspect the workspace before scaffolding. If an app exists, extend it. Inventory the active folders before importing. Keep a short internal source map recording page or story, original relative path, derived asset and any ambiguity. Pick two complete English articles, one per collection, and at least one verified gallery pair. Select one verified Media entry. Record which English copy and images belong together. If a document or pair cannot be verified, pick another authentic example and identify the gap.

### F2 · Establish the site and content model

For an empty workspace, default to Astro with TypeScript and locally stored, validated content for the draft. Keep a single content access layer so a durable Studio backend can supply the same templates later. Avoid setting up paid infrastructure for this pass. Separate public content from admin operations. No runtime file writes on Vercel as permanent storage.

Define stable IDs and slugs for stories, editable page sections, collection keys, publication status, asset references with alt text and credits, ordered gallery pairs, service tiles and media entries. Store editable titles, links, text and imagery outside presentation components. Read shared navigation, footer and author information from one place. Use only selected, optimised public assets with portable paths. A clean checkout should run without iCloud access once these assets have been prepared.

### F3 · Build a thin, complete public draft

Implement Home, My Story, Blog, an article route, Coaching, Media and Contact. Complete the homepage composition, shared header/footer and responsive navigation. Populate secondary pages with available final copy and representative verified assets. Make the two real articles readable end to end. Implement the collection filters and a small working keyword search over published titles and body text. Verify one term unique to each article and a zero-results state. Build the gallery toggle and expandable Coaching tiles. Link the coaching enquiry to the real Contact route until live booking is configured. Do not simulate successful bookings, subscriptions or enquiries. Keep pending integration notes in the handoff, away from visitors.

### F4 · Review it as a visitor

Run the production build and the project’s type/content checks. Open the built site locally at desktop and phone widths (suggested 1440 and 390 px). Compare Home and one article against their source exports. Check navigation, mobile overflow, readable type, media cropping, keyboard interaction and reduced motion. Walk Home → Blog → search → article and Home → Coaching → Contact. Test both sides of the gallery on mouse and touch. Record what was actually tested and any visible deviations. Verify internal routes, selected media and article URLs resolve. If browser verification is unavailable, state that explicitly.

**Return at the end of F4:** exact local run command and preview address, implemented routes, which real stories and gallery pair were used, build/check results, source conflicts, and a short list of deferred work. Stop at this reviewable draft. The project owner will give the next task.

## Later milestones · run separately after foundation review

| Order | Deliverable | Acceptance check |
| --- | --- | --- |
| 2A · Content and visual fidelity | Import remaining approved English stories in batches, map images and credits, finish verified gallery pairs and press entries. Resolve copy conflicts. Finish the hero motion where source assets support it. | Compare article counts with a deduplicated source inventory. Verify text and images against several originals per batch. Compare desktop and mobile captures with references. |
| 2B · Archive search | Extend the working search to the complete published corpus. Combine query and collection filtering and maintain index freshness after edits. | A newly published story is searchable, an unpublished one disappears, filters combine predictably and clearing search restores the collection. |
| 3A · Studio persistence and access | Build Osman-style owner access. Reuse a suitable authorised existing Studio implementation if available. Otherwise implement authenticated editing backed by durable content storage and media uploads. Keep draft and published versions separate. | An authorised owner can save a draft, reload it and preview it. Public readers see only published content. Content and assets survive deployment. |
| 3B · Editing and AI across pages | Make all content-bearing public pages and shared sections editable. Include blog creation, gallery pairing, services, media, navigation and footer. Add an explicit AI-assisted edit action within each page editor. Show proposed changes for review, then apply to a draft. Keep manual editing independent of AI availability. | Jolene can replace a hero image, publish a blog, edit a service and review or discard an AI suggestion. Changes appear only after publishing. Credentials remain server-side. |
| 4 · Direct coaching booking | Connect Jolene’s actual calendar or booking service and her available hours for the free 30-minute introduction. Handle visitor time zones, unavailable slots and confirmations. | A controlled test books an available time, blocks that slot for the next visitor and reaches the correct calendar. Never show confirmation on a failed booking. |
| 5A · Newsletter audience | Connect a client-owned email sending service. Verify the sending domain, configure the actual reply inbox, collect consent and support unsubscribe and collection preferences. Confirm current provider limits and any recurring cost with the owner. | Test subscription, preferences and unsubscribe with controlled addresses. Unsubscribed recipients remain excluded. |
| 5B · Newsletter publishing | Let Jolene select a published story, preview a branded email, send herself a test and explicitly send or schedule to the chosen audience. Persist campaign state and avoid duplicate delivery on retry. Keep the source story and newsletter consistent. | Preview, test and live sending are distinct. Use a test audience to verify links, eligibility and delivery status. A repeat request does not send the issue twice. |
| 6 · Vercel launch and handover | Deploy a preview first. Verify forms, booking, Studio permissions, newsletter sender, redirects for known old URLs, page metadata, sitemap, accessible navigation and image performance. Confirm the domain and existing email records before approved cutover. | Verify public and owner journeys on the final domain. Give Jolene a short walkthrough covering edits, publishing, booking availability and newsletter sends. |

The development subscription used to build the site is separate from production hosting, booking, email delivery and optional AI usage. Confirm account ownership and any recurring charges when those integrations are commissioned. Keep live subscriber lists, production credentials and private interview files outside the code repository.
