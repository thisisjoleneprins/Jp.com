#!/usr/bin/env bash
# Milestone 3B handoff, run on the Mac from the project root:  bash scripts/studio/handoff-3b.sh
# Checks everything locally (throwaway databases only), applies the additive Studio schema to Neon, verifies
# Neon, then commits to staging and pushes. Stops at the first failure; nothing is committed unless all pass.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p _work; exec > >(tee _work/handoff-3b.log) 2>&1
step() { printf '\n==== %s ====\n' "$*"; }
[ "$(git branch --show-current)" = staging ] || { echo "Switch to the staging branch first (git switch staging)."; exit 1; }

step "1 · install";            npm ci --no-audit --no-fund
step "2 · types + content";    npm run check
step "3 · build";              npm run build
step "4 · seed/import (offline)"; npm run db:test
step "5 · story journey, 3A (throwaway database)"; npm run test:studio
step "5b · full Studio walkthrough, 3B (throwaway database)"; npm run test:3b
step "6 · Neon: migrations (none new in 3B)"; npm run db:migrate
step "7 · Neon: seed check (keeps any Studio edits)"; npm run db:push
step "8 · Neon: live verification"; npm run db:verify

if grep -q '^FAIL' _work/handoff-3b.log; then echo "Some checks failed — nothing committed."; exit 1; fi
step "9 · commit to staging and push"
git add -A
if git diff --cached | grep -qE 'napi_[A-Za-z0-9]{8}|postgres(ql)?://[^:/@ ]+:[^@ ]+@|scrypt:[0-9]+:[0-9]+:[0-9]+:[A-Za-z0-9_-]{10,}'; then
  git reset -q; echo "STOP: a staged file contains a key, password hash or database password — nothing committed."; exit 1
fi
git status --short | head -80
git commit -q -F - <<'MSG'
Studio 3B: every page editable, media library, AI suggestions

- All content read from Neon at request time; every public page cached by Vercel ISR and refreshed on publish
- Editors for Home, My Story, Blog page, Coaching tiles, Contact, menu/footer, author, gallery (order, pairs), press
- Stories: photo blocks (single/pair), Import from Word, AI suggestions; previews render the real page views
- Media library: upload (AVIF/WebP/JPEG), replace, alt text, credit, focus point, where-used, safe delete; private drafts via /m
- AI suggestions per field (Anthropic or labelled test adapter), side-by-side diff, accept/discard, validated
- Tests: 3B walkthrough 100/100, 3A journey 75/75; docs, review notes and decisions log updated

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CQo8LgKF4qLQ3UWG8VUvUy
MSG
git log --oneline -3
git push origin staging
echo; echo "HANDOFF 3B FINISHED"
