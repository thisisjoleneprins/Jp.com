# Phase 4 · Direct coaching bookings

Work in `/Users/adityavats/Jp.com`. Add a way to choose a time and book Jolene’s free 30-minute introductory conversation directly from the Coaching page. Complete **Run 4A** now. Continue into **Run 4B** when an authorised test event, connected calendar and test recipient are available. If any are missing, finish 4A and report exactly what is needed for 4B. Leave production activation for Phase 6 and newsletters for Phase 5.

## Before changing code

- Read `JP_WEBSITE_FOUNDATION.md` and the Studio sections of `README.md`, `docs/review-notes.md` and `docs/decisions-and-gaps.md`. Check `git status`. Phase 3B code may still be uncommitted. Build on the working tree and preserve the existing changes.
- Open `src/pages/coaching.astro`, `src/views/Coaching.astro`, `src/content/pages/coaching.json`, `src/views/Contact.astro`, `src/content/pages/contact.json` and the Studio preview route in `src/pages/studio/preview/`. The public Coaching view and Studio preview share a renderer. The live page reads the published Coaching document and Vercel caches the public page through ISR. The JSON files seed the database.
- The Individuals and Artists & Creatives tiles and the closing CTA currently use `/contact#coaching`. Companies & Organisations has its own enquiry at `/contact#organisations`. Some existing links, including My Story, also use `/contact#coaching`. Keep that anchor and its email option working.

## Run 4A · Build and verify the site integration

### 1. Choose how to connect the scheduler

Use Jolene’s existing scheduler if it supports a single event embed, the right calendar connection and the required booking flow. If no provider is known, use **Calendly as the provisional implementation choice**. Implement one provider in this phase. Use its supported inline embed for a single event, and use the same event’s hosted booking URL as a direct link. Keep the provider responsible for slot availability, calendar conflict checks, confirmation, cancellations and rescheduling. The JP application can leave booking details with the provider and avoid a separate appointment database, calendar API and webhooks. Confirm embed, reminders and any required plan with the actual account before promising them. [Calendly embed setup](https://calendly.com/help/how-to-add-calendly-to-your-website) · [Calendar connection](https://calendly.com/help/connect-your-calendar-to-calendly) · [Time zones](https://calendly.com/help/time-zones-overview)

Use one deployment-configured public event URL and an explicit enable setting. Document both in `.env.example` and the relevant README section. Validate an HTTPS URL for the supported provider and event path before rendering it. Use the provider’s documented URL and script origins. Keep these settings separate from editable rich text and AI suggestions. Record whether changing them on Vercel requires a redeploy and how to verify the cached page after a change. The default state should leave existing contact actions usable.

### 2. Add booking to the Coaching page

- Add a single booking section below the existing service tiles, near the closing CTA. Use the current typography, button styling and spacing. Suggested copy is **Book a free 30-minute introduction**. Confirm meeting format and location before mentioning either in the booking module.
- When configured, route the Individuals, Artists & Creatives and closing intake CTAs to the booking section when their edited target still points to the default `/contact#coaching`. Preserve Studio-edited labels and intentional alternate destinations. Keep the organisations enquiry as its own action. Test this with published content and private previews. Preserve archived URLs and navigation.
- Load the provider embed only when a visitor activates the scheduler on Coaching. Keep an ordinary link to the provider’s booking page available for visitors using blocked scripts or assistive technology. Also keep an enquiry link to `/contact#coaching` available for visitors who prefer email or cannot access the provider. If setup is missing or invalid, render the existing contact path and omit the calendar. If an embed fails to initialise, keep the hosted booking and enquiry links accessible. If the provider displays a booked-out schedule, leave the enquiry option visible.
- Make the section usable by keyboard and at phone widths. Give the embed an accessible name, and reserve enough space once activated so a visitor can use the scheduler without horizontal scrolling. Keep the Studio preview safe to inspect without loading a real calendar or starting a booking. If the provider needs cookie or privacy configuration, keep its notices enabled and document the production setup for Phase 6.
- Treat the provider screen and its email or calendar invitation as the confirmation. Loading a widget or clicking through is never a booking confirmation. Keep intake free and avoid collecting contact details or sensitive coaching information in JP. Preserve the rest of the Coaching content, blog search and Studio publishing.

### 3. Verify the local integration

Use the existing disposable PGlite harness (`scripts/studio/harness.mjs`) or the Studio dev environment. Exercise the enabled path with an intercepted browser fixture or an approved test event. Keep fixture data inside the test runner so the public site cannot ship a pretend calendar. Do not use production Neon, the live calendar or real customer data in local tests.

| Check | Expected result |
| --- | --- |
| Configuration absent, disabled or invalid | Coaching and Contact render. Intake CTAs lead to the working contact section. There is no provider script or broken widget. |
| Valid test event | The default intake CTAs reach the booking section. The organisations CTA still opens its enquiry. A custom CTA edited in Studio keeps its target. |
| Initial page load and navigation | Coaching does not contact the scheduler before activation. Other pages and Studio previews make no scheduler requests. |
| Embed activates, or its script is blocked | The enabled path can open the scheduler. The hosted link works without the embed script, and the Coaching enquiry remains available. The site shows no premature confirmation. |
| Desktop and phone walkthrough | Check at approximately 1440 px and 390 px with keyboard navigation, focus, readable labels and no overflow. Expand the tiles before testing their buttons. |
| Existing features | Run `npm run check`, `npm run build` and the existing Studio 3B acceptance suite against the built local app. Verify `/blog` and `/search-index.json` still work. Record any baseline failure with its exact command and result. |

## Run 4B · Verify the real calendar on a private preview

### 1. Confirm Jolene’s settings

Confirm which account she owns, where new events should appear, and which calendars mark busy times. Set up a **30-minute, no-payment, one-to-one** intake event. Use `Europe/Amsterdam` as the proposed organiser timezone and confirm it with Jolene. Check weekly hours, one-off exceptions, minimum notice, any buffers and how far ahead people can book. Have Jolene confirm whether the public event is online, in person in Amsterdam, or offers a choice. If the approved event only supports one format, reflect that in the booking copy and keep the enquiry route available for other arrangements. Confirm the meeting details, cancellation and rescheduling options, and which confirmation and reminder features her plan includes. Ask only for missing setup details and have Jolene connect her calendar through the provider’s own authorisation screen.

### 2. Prove a booking from start to finish

Use a private preview with a separate test event and an authorised test recipient. If that preview is unavailable, run the site locally with the same test event and record that deployment verification remains open. Get approval before any test creates an event on Jolene’s real calendar. Use controlled test slots, then clean up created bookings and holds. Record outcomes without personal details or calendar contents.

| Journey | Evidence to capture |
| --- | --- |
| Availability and time zone | An approved busy hold blocks an overlapping slot. An available slot displays the same instant in Amsterdam and the visitor’s zone, for example `Asia/Kolkata`. Check a date around a daylight-saving transition if the test schedule allows it. |
| Successful booking | The visitor chooses a slot from Coaching. The provider confirms a free 30-minute intake. The event appears in the intended calendar and the visitor receives the correct time and meeting details. The booked slot is no longer available to a second visitor. |
| Reschedule and cancel | The authorised recipient can use the provider’s controls. The calendar updates, and the original slot is released where the schedule still permits it. Clean up the final booking. |
| Reminders and access | Verify the reminder if enabled and feasible. Otherwise record the plan limit or the outstanding reminder test. Repeat the visitor flow on a phone through the embed or hosted fallback. |
| Deployment and rollback | Verify the preview’s enabled state and how turning off the integration restores contact CTAs. If Vercel is used, check the current version of `/coaching` after changing configuration. Leave production disabled in this phase. |

## Deliverable

Update the existing README with setup and the existing review and decisions notes with results. Give Aditya the local or private preview URL, the working visitor path, commands and actual outcomes, the provider used and the status of the real-calendar test. Include a short owner walkthrough showing where Jolene changes available hours, blocks a day and manages a booking. If 4B is blocked, identify the exact missing account, calendar setting, test permission or preview capability. Mark the site integration and real-calendar verification separately. Stop after Phase 4.
