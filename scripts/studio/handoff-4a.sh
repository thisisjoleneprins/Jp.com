#!/usr/bin/env bash
# Phase 4A handoff (also commits Studio 3B if it is still uncommitted), run on the Mac from the project root:  bash scripts/studio/handoff-3b.sh
# Checks everything locally (throwaway databases only), applies the additive Studio schema to Neon, verifies
# Neon, then commits to staging and pushes. Stops at the first failure; nothing is committed unless all pass.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p _work; exec > >(tee _work/handoff-4a.log) 2>&1
step() { printf '\n==== %s ====\n' "$*"; }
[ "$(git branch --show-current)" = staging ] || { echo "Switch to the staging branch first (git switch staging)."; exit 1; }

step "1 · install";            npm ci --no-audit --no-fund
step "2 · types + content";    npm run check
step "3 · build";              npm run build
step "4 · seed/import (offline)"; npm run db:test
step "5 · story journey, 3A (throwaway database)"; npm run test:studio
step "5b · full Studio walkthrough, 3B (throwaway database)"; npm run test:3b
step "5c · booking integration, 4A (throwaway database)"; npm run test:4a
step "5d · booking in Chrome, 4A (intercepted test scheduler)"; npm run test:4a:browser
step "6 · Neon: migrations (none new in 3B)"; npm run db:migrate
step "7 · Neon: seed check (keeps any Studio edits)"; npm run db:push
step "8 · Neon: live verification"; npm run db:verify

if grep -q '^FAIL' _work/handoff-4a.log; then echo "Some checks failed — nothing committed."; exit 1; fi
step "9 · commit to staging and push"
git add -A
if git diff --cached | grep -qE 'napi_[A-Za-z0-9]{8}|postgres(ql)?://[^:/@ ]+:[^@ ]+@|scrypt:[0-9]+:[0-9]+:[0-9]+:[A-Za-z0-9_-]{10,}'; then
  git reset -q; echo "STOP: a staged file contains a key, password hash or database password — nothing committed."; exit 1
fi
git status --short | head -80
if git log --oneline | grep -q "Studio 3B"; then TITLE="Phase 4A: book the free intro from the Coaching page (Calendly / Cal.com)"; else TITLE="Studio 3B + Phase 4A: full Studio, media library, AI suggestions, Coaching bookings"; fi
git commit -q -F - <<MSG
$TITLE

- Phase 4A: booking section on Coaching (Calendly or Cal.com — Cal.com for Apple Calendar) (BOOKING_ENABLED + BOOKING_EVENT_URL, validated, off by default);
  intake CTAs still pointing at /contact#coaching lead to it; script loads only on "Choose a time"; hosted link and
  enquiry always available; Studio previews never load a calendar; nothing about bookings stored on the site
- Tests: booking 93/93 + browser 24/24 (intercepted fixtures), 3B 100/100, 3A 75/75
- Studio 3B (if not yet committed): every page editable, media library, AI suggestions, all content from Neon
- Docs: README, review notes, decisions D53–D60, gaps G44–G51 (4B blocked: account, calendar, test event, approval)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CQo8LgKF4qLQ3UWG8VUvUy
MSG
git log --oneline -3
git push origin staging
echo; echo "HANDOFF 4A FINISHED"
