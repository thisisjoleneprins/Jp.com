#!/usr/bin/env bash
# Milestone 3A handoff, run on the Mac from the project root:  bash scripts/studio/handoff-3a.sh
# Checks everything locally (throwaway databases only), applies the additive Studio schema to Neon, verifies
# Neon, then commits to staging and pushes. Stops at the first failure; nothing is committed unless all pass.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p _work; exec > >(tee _work/handoff-3a.log) 2>&1
step() { printf '\n==== %s ====\n' "$*"; }
[ "$(git branch --show-current)" = staging ] || { echo "Switch to the staging branch first (git switch staging)."; exit 1; }

step "1 · install";            npm ci --no-audit --no-fund
step "2 · types + content";    npm run check
step "3 · build";              npm run build
step "4 · seed/import (offline)"; npm run db:test
step "5 · editing journey (throwaway database)"; npm run test:studio
step "6 · Neon: apply Studio tables (additive)"; npm run db:migrate
step "7 · Neon: seed check (keeps any Studio edits)"; npm run db:push
step "8 · Neon: live verification"; npm run db:verify

if grep -q '^FAIL' _work/handoff-3a.log; then echo "Some checks failed — nothing committed."; exit 1; fi
step "9 · commit to staging and push"
git add -A
if git diff --cached | grep -qE 'napi_[A-Za-z0-9]{8}|postgres(ql)?://[^:/@ ]+:[^@ ]+@|scrypt:[0-9]+:[0-9]+:[0-9]+:[A-Za-z0-9_-]{10,}'; then
  git reset -q; echo "STOP: a staged file contains a key, password hash or database password — nothing committed."; exit 1
fi
git status --short | head -80
git commit -q -F - <<'MSG'
Studio 3A: owner sign-in and Stories editor, published content from Neon with on-demand refresh

- Stories read from Neon at request time; home, blog, articles and search cached by Vercel ISR and refreshed on publish
- Owner access: server-side sessions, throttled sign-in, same-origin writes, private no-store Studio
- Stories editor: list, create, save draft (stale-save safe), preview with the article renderer, publish, unpublish
- Migration 0002, re-runnable seed that keeps owner edits, src/content kept as migration input
- Tests: 75-check editing journey on a throwaway database; docs and decisions log updated

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CQo8LgKF4qLQ3UWG8VUvUy
MSG
git log --oneline -3
git push origin staging
echo; echo "HANDOFF 3A FINISHED"
