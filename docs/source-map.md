# Source map (internal)

Asset root (read only): `~/Library/Mobile Documents/com~apple~CloudDocs/JP Website`. Paths below are relative to it.
`WP/` = `Website pages/Website pages/`. Derived files live in `public/media/<id>-<width>.{jpg,webp}`.

## Copy

| Surface | Source (final November copy) | Derived content | Notes |
| --- | --- | --- | --- |
| Home | `WP/01. Home/Text /Landing page text/Landingpage text_Nov 2026_Final.pages` | `src/content/pages/home.json` | “Note to Developer” lines excluded. |
| My Story | `WP/02. About/Text/Text/My Story_Final_Nov 2026.pages` | `pages/my-story.json` | `Previous (don't use)` skipped. |
| Author (articles) | `WP/11. About the author text/About the Author_Final_Nov 2026.pages` | `site/author.json` | `Previous/` skipped. Names former series — flagged. |
| Blog intro | `WP/03. Blog desktop/Text/Introduction under headline/Introduction Blog.pages` | `pages/blog.json` | `Text/Headline /` folder is **empty** — no sourced headline. |
| Coaching | `WP/08. My Services/Text/Service Page_Nov 2026_Final.pages`; layout `…/Design/Redesign Service page Nov2026.key`, `…/Screenshot 2026-11-26 at 11.53.20.png`, `…/14.1 Consultancy_desktopV1.png` | `pages/coaching.json` | Heading conflicts, see review notes. |
| Contact | `WP/09. Contact /Text/Get in touch_nov 2026_Final.pages` | `pages/contact.json` | Email addresses are from this file. |
| Footer line | Home final copy (“FOOTER: Change …”) | `site/settings.json` | |
| Media list | `WP/05. Media/Publication overview/Media Overview Jolene.pages` | `media.json` | Interview drafts / internal notes not imported. |
| Developer briefing | `DEVELOPER BRIEFING: joleneprins.com .pages` | structure decisions | |

Pages/Keynote files are IWA packages; text was extracted with `scripts/iwork_text.py` (no macOS export needed).

## Stories (2 of the English corpus; one per collection)

| Story | Collection | English source | Images |
| --- | --- | --- | --- |
| `horn-please` — “Horn Please!” | Beyond Two Worlds (BTS) | `WP/04. Blog Article/Blogs Beyond Two Worlds/Blogs BTS/09. Horn Please/Blog/HORN PLEASE.pages` (headings confirmed against `HORN PLEASE.docx` bold runs) | main `…/Main image/Original/For-website.jpg`; card `…/Main image/Medium Banners 5.jpg`; portrait `Website pages/Images Blogs_resized/Artboard 18.jpg` (same truck, matched visually + page folder `Blog Image/Artboard 18.jpg`); inline `…/Additional images/IN_iStock-1402850289_Credit Dinesh Ahir.jpg`, `…/Additional images/iStock-465151144_Credit OceanFishing.jpg`. `Don't use/` image skipped. Dutch copy not used. |
| `the-heart-of-valentines-day` | Beyond the Work | `WP/04. Blog Article/Blogs Beyond The Work/06. The heart of Valetine's Day/Blog/Blog ENG/The Heart of Valentine’s Day.pages` | main `…/Main Image/For-website.jpg`. No portrait crop exists in `Images Blogs_resized`; `Resized Image/` and `Additional Image/` are empty. |

Not chosen this pass: *The Hazing Ritual* (contains editing residue, e.g. “It’s is”, “as part It’s all part of”), *Eavesdropping* (very short).

## Gallery pairs (verified against labelled originals in `WP/08. Gallery/Images/Original Images`)

Resized files were matched to the `IN_…`/`NL_…` originals by image fingerprint and checked by eye.
**The un-suffixed number is not always India** (Roundabout 15, Shoes 12, Streetfood 11, Streetimage 21 and
Transport bicycle 13 are Netherlands-first), so every pair must be verified individually. Bench (20/20a) did
not match its originals closely (different crop) and was not used.

| Pair | India | Netherlands | Credits (from original filenames) |
| --- | --- | --- | --- |
| Gate | `WP/08. Gallery/Resized Gallery images/Gate/17.jpg` | `…/Gate/17A.jpg` | f9photos / iStock (both) |
| Police | `…/Police/16.jpg` | `…/Police/16a.jpg` | Dinesh Ahir / iStock; Mihajlo Maricic / iStock |
| Cow | `…/Cow/2.jpg` | `…/Cow/2a.jpg` | master2 / iStock; Clara Bastian / iStock |

Both images in a pair get the identical centred 3:2 crop. The Prysm project nested under `Roundabout/` was excluded.

## Media entries (verified live on 4 Dec 2026)

| Entry | Article URL | Issue URL | Image |
| --- | --- | --- | --- |
| The Enterprise World — “Jolene Prins: Building Businesses That Value People and Purpose”, 7 May 2025 (cover story) | theenterpriseworld.com/jolene-prins-they-visualize-value/ | theenterpriseworld.com/influential-women-leaders-jolene/ (“The Most Influential Women Leaders To Watch In 2025”, May 2025) | `WP/05. Media/Interviews/Enterprise World/Cover.jpeg` (issue cover) |
| CIO Views — “Jolene Prins and THEY Visualize Value Beyond Words”, 1 Aug 2025 | cioviews.com/jolene-prins-and-they-visualize-value-beyond-words/ | cioviews.com/top-10-most-empowering-women-in-business-2025-aug-01/ | `WP/05. Media/Interviews/CIO Views/Cover Page(web).jpg` (issue cover) |

Dates come from the publishers’ page metadata. Alfrik’s page could not be fetched for verification; it and the
other overview entries (Business Leaders Review, Businesspress.online, All Around Worlds, India Insight Festival) stay unpublished until checked.

## Other images

| Asset id | Source |
| --- | --- |
| `home-hero-poster` | `WP/01. Home/Images/Landing page image/4.jpg` (flattened composite) |
| `home-hero-windmill` (mp4) | `WP/01. Home/Images/Landing page image/iStock-467572222.mp4` (19.52 s, re-encoded H.264, no audio) |
| `home-quote` | `WP/01. Home/Images/Quote wooden shoes Image/DSC_2652_JPEG - 2048px para uso web.jpg` |
| `my-story-portrait` | `WP/02. About/Images/Main image/DSC_2244_MAX RESOLUCION (jpg).jpg` |
| `author-portrait` | `WP/08. My Services/Images/DSC_0807.JPG` (head-and-shoulders crop) — no dedicated author photo in the sources |
| `blog-hero` | `WP/03. Blog desktop/Main Image/Blog image 1.jpg` |
| `coaching-hero` | `WP/08. My Services/Images/Main image/3679.jpg` |
| `coaching-organisations` / `-individuals` / `-artists` | `WP/08. My Services/Images/DSC_0868.JPG` / `DSC_0777.JPG` / `DSC_1137.JPG` (6:5 crops) |


---

# Phase 2 additions (4 Dec 2026)

## Story ledger — every distinct English story

Source paths are relative to `Website pages/Website pages/04. Blog Article/` and the story folder. Images are main/card/portrait + inline figures, all from the story's own folder (artboard crops from `Blog Image/` or the same files in `Images Blogs_resized`). Order = stable editorial order for undated stories (interleaves BTS, BWS and Beyond the Work by series number).

| Order | Slug | Collection (series) | English source | Images | Credits recorded | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | `running-late-right-on-time` | Beyond Two Worlds (BTS 01) | `01. Running late, right on Time/Blog/ENG-Running late, right on Time.pages` | 2 + 2 inline | Sonia Dhankhar / iStock; Vinayak Jagtap / iStock | **published** | Pages only |
| 11 | `lucky-duck` | Beyond Two Worlds (BWS 02) | `02. Lucky Duck, despite the revised culture shock/Blog/ENG-Lucky duck, despite the revised culture shock.pages` | 3 + 2 inline | Kateryna Kovarzh / iStock; Parichart Thongmee / iStock | **published** | Word = Pages word-for-word |
| 12 | `eavesdropping` | Beyond the Work (BtW 01) | `01. Eavesdropping/Blog/ENG-Eavesdropping.pages` | 1 + 0 inline | — | **published** | Word = Pages word-for-word |
| 13 | `the-other-side-of-the-house` | Beyond Two Worlds (BTS 02) | `02. The other side of the house/Blog/ENG-The other side of the house .pages` | 2 + 2 inline | Kazi MD Mahtab Uddin / iStock; vkbhat / iStock | **published** | Word = Pages word-for-word |
| 14 | `the-addiction-of-flying-business-class` | Beyond Two Worlds (BWS 03) | `03. The addiction of flying business class/Blog/ENG- The addiction of flying Business Class.pages` | 2 + 2 inline | EoNaYa / iStock; VEX Collective / iStock | **published** | Word = Pages word-for-word |
| 15 | `why-isnt-this-going-faster` | Beyond Two Worlds (BTS 03) | `03. why isn't this going Faster/Blog/IN-Why Isn't this going faster.pages` | 2 + 2 inline | Lalam / iStock; Lindrik / iStock | **published** | Word = Pages word-for-word |
| 16 | `a-gap-year-after-40` | Beyond Two Worlds (BWS 04) | `04. A gap year after 40/Blog/ENG- A gap year after 40.pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 17 | `the-hazing-ritual` | Beyond the Work (BtW 04) | `04. The Hazing Ritual/Blog/Blog ENG/The Hazing Ritual.pages` | 1 + 3 inline | Guarant / Dreamstime; Poike2017 / Dreamstime; Vitalius / Dreamstime | **published** | Pages only |
| 18 | `rediscovering-pushkar` | Beyond Two Worlds (BTS 04) | `04. Rediscovering Pushkar/Blog/ENG- Rediscoverig Pushkar.pages` | 2 + 2 inline | Emily M Wilson / iStock; Sakshi Jain / iStock | **published** | Word = Pages word-for-word |
| 19 | `landour-love-and-letting-go` | Beyond Two Worlds (BWS 05) | `05. Travellng solo/Blog/ENG- Landour, love and letting go.pages` | 3 + 2 inline | FTiare / iStock | **published** | Word = Pages word-for-word |
| 20 | `roughing-it` | Beyond Two Worlds (BTS 05) | `05. Roughing it/Blog/IN_Roughing it .pages` | 3 + 2 inline | Vardhan / iStock; sam eder / iStock | **published** | Word = Pages word-for-word |
| 21 | `indian-men-dont-kiss` | Beyond Two Worlds (BWS 06) | `06. Indian men don't kiss.../Blog/ENG- Indian men don’t kiss….pages` | 3 + 2 inline | MaximFesenko / iStock; nicoletaionescu / iStock | **published** | Word = Pages word-for-word |
| 22 | `do-you-like-spicy-food` | Beyond Two Worlds (BTS 06) | `06. Do you Like Spicy Food/Blog/IN_Do you like spicy food? .pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 23 | `navigating-power-outages-in-the-west` | Beyond Two Worlds (BWS 08) | `08. Navigating Power Outages in the West/Blog/ENG- Navigating Power Outages in the West.pages` | 2 + 2 inline | BeritK / iStock; Jasper Neupane / iStock; jack-sooksan / iStock | **published** | Word = Pages word-for-word |
| 24 | `finding-the-care-in-healthcare` | Beyond Two Worlds (BTS 07) | `07. Finding the Care in Health/Blog/Finding the “care” in “healthcare”.pages` | 3 + 2 inline | Jolene Prins; vinodkumar Amberkhane / iStock | **published** | Word = Pages word-for-word |
| 25 | `abroad-for-the-very-first-time` | Beyond Two Worlds (BWS 09) | `09. Abroad for the Very FIrst Time/Blog/ENG- Abroad for the very first time….pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 26 | `pinning-my-hopes-on-artificial-rain` | Beyond Two Worlds (BTS 08) | `08. Pinning my hope son artificial rain/Blog/Pinning my hopes on artificial rain .pages` | 3 + 2 inline | bruev / iStock; reddees / iStock | **published** | Word = Pages word-for-word |
| 27 | `a-fresh-look-at-dutch-culture` | Beyond Two Worlds (BWS 10) | `10. A Fresh Look at Dutch Culture/Blog/ENG- A Fresh Look at Dutch Culture.pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 28 | `horn-please` | Beyond Two Worlds (BTS 09) | `09. Horn Please/Blog/HORN PLEASE.pages` | 3 + 2 inline | Dinesh Ahir / iStock; OceanFishing / iStock | **published** | existing (foundation), not re-imported; Word = Pages word-for-word |
| 29 | `pure-intentions` | Beyond Two Worlds (BWS 12) | `12. Pure Intentions/Blog/ENG-Pure Intentions.pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 30 | `the-heart-of-valentines-day` | Beyond the Work (BtW 06) | `06. The heart of Valetine's Day/Blog/Blog ENG/The Heart of Valentine’s Day.pages` | 1 + 0 inline | — | **published** | existing (foundation), not re-imported; Pages only |
| 31 | `hitting-the-books-to-learn-hindi` | Beyond Two Worlds (BTS 10) | `10. Hitting the Books/Blog/Hitting the books to learn Hindi.pages` | 3 + 2 inline | Jolene Prins | **published** | Word = Pages word-for-word |
| 32 | `should-i-be-married` | Beyond Two Worlds (BWS 13) | `13. Should I be Married/Blog/ENG- Should I be married?.pages` | 3 + 2 inline | kieferpix / iStock | **published** | Word = Pages word-for-word |
| 33 | `living-and-surviving-in-delhis-traffic` | Beyond Two Worlds (BTS 11) | `11. Living in Delhi's Traffic/Blog/IN_Why a Driver is Worth Gold.pages` | 3 + 2 inline | Jolene Prins; patreon.com/shahz / iStock | **published** | Word = Pages word-for-word |
| 34 | `the-tap` | Beyond Two Worlds (BWS 15) | `15. The Tap/The tab that followed me home.pages` | 1 + 2 inline | Edimar Barbosa / iStock; Gatot Adriansyah / iStock; Renphoto / iStock | **published** | Pages only |
| 35 | `the-fine-art-of-negotiating` | Beyond Two Worlds (BTS 12) | `12. The fine art of negotiating /Blog/ENG-The fine art of negotiating.pages` | 3 + 2 inline | — | **published** | Word = Pages word-for-word |
| 36 | `a-simple-habit-from-amsterdam` | Beyond Two Worlds (BTS 13) | `13. How a simple habit from Amsterdam found its way/Blog/ENG_How a Simple Habit from Amsterdam Found Its Way to Delhi and Why It Matters.pages` | 3 + 2 inline | Nitish Gupta / iStock; RuslanKaln / iStock | **published** | Word = Pages word-for-word |
| 37 | `finally-going-home` | Beyond Two Worlds (BTS 14) | `14. Going Home/Blog/ENG_Going home, even though I've never been there.pages` | 1 + 0 inline | EyeEm Mobile GmbH / iStock | **published** | Pages only; Additional Images holds ten candidates (eight uncredited istockphoto 1024px comps plus two shoot photos) with no selection; none used. |
| 38 | `cultural-immersion` | Beyond Two Worlds (BTS 15) | `15. Immersing Culture/15. Cultural Immersion .pages` | 2 + 0 inline | Olga Gavrilova / iStock | **published** | Pages only; Two crop variants exist (‘… for website’ and ‘2 … image’); the unnumbered pair is used. Loose candidate photos in the folder have no selection; none used inline. |

### Held (not published)

| Slug | Collection | Source | Why held |
| --- | --- | --- | --- |
| `dealing-with-the-dutch` | Beyond Two Worlds | `Dealing with the Dutch/Dealing with the Dutch.pages` | Not written by Jolene: first-person account by a THEY team member (refers to ‘my Managing Director, Jolene Prins’). No author, images or approval for a guest post. Needs owner decision. |
| `first-steps-to-independence` | Beyond Two Worlds | `14. First step to indepency/Blog/ENG_First Steps to Indepency.pages` | Source still contains editorial scaffolding: a LinkedIn intro and an unresolved ‘Quote Option:’ with two candidate pull quotes. No Word copy. Its main image (iStock-2210816705) is also filed in the Cultural Immersion folder; additional images are ten uncredited 1024px comps. Needs owner choice of quote and images. |

### Coverage

31 unique English candidates = **29 published** (Beyond Two Worlds 26, Beyond the Work 3) + **2 held**.
Accounted for separately and not imported: 49 Dutch translation files (Pages + Word), 2 Hindi files (*Indian men don't kiss…*), 23 English Word copies (each compared word for word with its Pages file: identical wording, differences only in paragraph breaks — Pages breaks kept), 2 PDF copies, 133 banner/resized JPGs in `Blog Banners/` and `Resized Images/` (duplicates of the per-story crops), `Blog Banners/Updated Titles- BTS.pages` (empty).

### Import method

`scripts/import_story.py` (stage-first) → `staging/` (git-ignored) → proof report → `scripts/promote_story.py --publish`. The importer reads Pages paragraph/character styles (`scripts/pages_styles.py`), strips only structural labels (Title:/Subhead:/Content:/Keywords…/Date written…), and proves word-for-word that output text + recorded label drops = source text, in order, plus equality with the Word copy where one exists. Roles: excerpted subheads (a short standalone line whose wording reappears in the neighbouring paragraphs — the article export sets these as serif headings) and bold lines → headings; bold/italic lines in double quotes → pull quotes; text after an underscore rule → footnotes (markers set as superscripts). Promotion refuses failed proofs, existing files (without `--replace`) and missing alt text.

## Gallery ledger — all 22 subjects in `08. Gallery/Resized Gallery images` (top-level copy, as instructed)

Each resized file was matched to its country-labelled original in `Images/Original Images` by fingerprint and by eye. **The un-suffixed number is the Netherlands for Shoes, Streetfood, Streetimage, Transport bicycle and Roundabout.** Tower: both originals are labelled `IN_`, but `3a`/`IN_iStock-2202677852 (serts)` is Amsterdam's Munttoren and `3`/`IN_iStock-824917746 (vijay kumar)` is Delhi's Qutub Minar — country decided by subject. Bench re-checked: 20/20a are wider crops of the labelled originals (verified by eye; the fingerprint miss was only the crop). `Images/Resized Gallery images` differs for Flowermarket, Roundabout and Tractor and was not used. Prysm material under `Roundabout/` excluded. Both images of a pair get the same crop (the pair's own aspect ratio). Order follows the source numbering 1–22.

| # | Subject | India | Netherlands | Credits (from original filenames) | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | Beach | `Beach/1.jpg` | `Beach/1a.jpg` | worldwidephotoweb / iStock · catolla / iStock | verified, published |
| 2 | Cow | `Cow/2.jpg` | `Cow/2a.jpg` | master2 / iStock · Clara Bastian / iStock | verified, published |
| 3 | Tower | `Tower/3.jpg` | `Tower/3a.jpg` | vijay kumar / iStock · serts / iStock | verified, published |
| 4 | Mother And Child | `Mother and Child/4.jpg` | `Mother and Child/4a.jpg` | EyeEm Mobile GmbH / iStock · gregory lee / iStock | verified, published |
| 5 | Laundry | `Laundry/5.jpg` | `Laundry/5a.jpg` | AusteGuogaite / iStock · kruwt / iStock | verified, published |
| 6 | Metro Station | `Metro Station/6.jpg` | `Metro Station/6a.jpg` | Mirko Kuzmanovic / iStock · David Peperkamp / iStock | verified, published |
| 7 | Parliament | `Parliament/7.jpg` | `Parliament/7a.jpg` | saiko3p / iStock · neirfy / iStock | verified, published |
| 8 | Schoolkids | `Schoolkids/8.jpg` | `Schoolkids/8a.jpg` | lakshmiprasad S / iStock · dusanpetkovic / iStock | verified, published |
| 9 | Traffic | `Traffic/9.jpg` | `Traffic/9a.jpg` | shigemitsu / iStock · DutchScenery / iStock | verified, published |
| 10 | Tractor | `Tractor/10.jpg` | `Tractor/10a.jpg` | picture Umar / iStock · EKH-Pictures / iStock | verified, published |
| 11 | Streetfood | `Streetfood/11a.jpg` | `Streetfood/11.jpg` | AROYBARMAN / iStock · extravagantni / iStock | verified, published |
| 12 | Shoes | `Shoes/12a.jpg` | `Shoes/12.jpg` | Carlos Martinez Subirats / iStock · Tamer ALKIS / iStock | verified, published |
| 13 | Transport Bicycle | `Transport bicycle/13a.jpg` | `Transport bicycle/13.jpg` | urbancow / iStock · Liefvoort / iStock | verified, published |
| 14 | Schoolbus | `Schoolbus/14.jpg` | `Schoolbus/14a.jpg` | stockimagesbank / iStock · dusanpetkovic / iStock | verified, published |
| 15 | Roundabout | `Roundabout/15a.jpg` | `Roundabout/15.jpg` | Naresh Sharma / iStock · André Muller / iStock | verified, published |
| 16 | Police | `Police/16.jpg` | `Police/16a.jpg` | Dinesh Ahir / iStock · Mihajlo Maricic / iStock | verified, published |
| 17 | Gate | `Gate/17.jpg` | `Gate/17A.jpg` | f9photos / iStock · f9photos / iStock | verified, published |
| 18 | Flower Market | `Flowermarket/18.jpg` | `Flowermarket/18A.jpg` | alainfinger / iStock · Alexey Fedoren / iStock | verified, published |
| 19 | Bicycle | `Bicycle/19.jpg` | `Bicycle/19A.jpg` | karenpritchett / iStock · Cheschhh / iStock | verified, published |
| 20 | Bench | `Bench/20.jpg` | `Bench/20a.jpg` | LensTales17 / iStock · Marc Goldman / iStock | verified, published |
| 21 | Street | `Streetimage/21a.jpg` | `Streetimage/21.jpg` | Arkadij Schell / iStock · funky-data / iStock | verified, published |
| 22 | Fruit Market | `Fruitmarket/22.jpg` | `Fruitmarket/22a.jpg` | saiko3p / iStock · ttatty / iStock | verified, published |

## Media ledger (checked 4 Dec 2026)

| Entry | Destination | Evidence | Decision |
| --- | --- | --- | --- |
| CIO Views — article + Aug 2025 issue | cioviews.com | page metadata 1 Aug 2025; issue page lists her cover | published (foundation) |
| The Enterprise World — cover story + May 2025 issue | theenterpriseworld.com | page metadata 7 May 2025; issue page | published (foundation) |
| Business Leaders Review — “THEY VISUALIZE VALUE: Bridging Cultures, Stories, and Impact” | businessleadersreview.com/they-visualize-value-bridging-cultures-storiesand-impact/ | byline + metadata 3 Jul 2025; article under Featured Leaders. Supplied image `Business Leaders Review/Jolene Webimage.jpg` (`…-1.jpg` is a byte-identical copy) | published |
| Businesspress.online — “Top 10 Entrepreneurs Who Will Shape the Future in 2025”, No. 4 “Jolene P.” | businesspress.online/meet-top-10-entrepreneurs/ | list dated 1 Apr 2025; page names only “Jolene P.”, but its section heading and opening match `05. Media/Interviews/Businesspress online/Businesspress.online.pages` word for word | published as list feature, no image supplied |
| All Around Worlds — “World’s Top 50 Leaders to follow in 2025”, profile | allaroundworlds.com/top-list/worlds-top-50-leaders/jolene-prins/ | profile page in a list; no publication date shown | published as list feature, undated, no image supplied |
| Alfrik — “Jolene Prins Shares Insights From Her Cross-Cultural Leadership Journey” | alfrik.com/blog/… | page could not be fetched (client error, twice) | **held** (draft in `media.json`) |
| India Insight Festival — session page | indiainsightfestival.nl/sessies/… | site unreachable (robots.txt error); an event listing, not a publication | **held** |

Interview preparation, questionnaires, certificates, contracts and transcripts in `05. Media` were not imported.

## G1 · Hero gateway (derived)

`scripts/derive_gateway.py` segments the arch opening in `01. Home/Images/Landing page image/4.jpg` (warm stone vs. sky; apex row 56, opening ends at row 711 where the lavender bed begins), mirrors it about x = 959, opens it by 3 px to remove the sky halo, and writes `home-hero-gateway-{960,1920}.webp` with alpha. The windmill clip `iStock-467572222.mp4` is re-encoded as `home-hero-windmill-framed.mp4` (1280×720) with a 300 px right offset (left strip mirrored) so the windmill sits inside the arch. Both share 16:9 + object-fit: cover, so they stay registered at every width. The lavender bed and tiled floor of the composite remain part of the foreground layer.
