#!/usr/bin/env bash
# Finishes scripts/neon-setup.sh after its checks passed: image check, report, commit to staging, push.
# Run on the Mac:  bash scripts/neon-finish.sh
set -euo pipefail
cd "$(dirname "$0")/.."
exec > >(tee _work/neon-finish.log) 2>&1
step() { printf '\n==== %s ====\n' "$*"; }
[ "$(git branch --show-current)" = staging ] || { echo "not on staging"; exit 1; }
grep -q '^5 pass / 5' _work/neon-setup.log && grep -q 'pulled published snapshot from neon' _work/neon-setup.log || { echo "neon-setup.log does not show passing checks"; exit 1; }
npm run db:test

step "hero image"
npx astro preview --port 4329 >/dev/null 2>&1 & PREVIEW=$!
trap 'kill $PREVIEW 2>/dev/null || true' EXIT
for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:4329/ && break; sleep 1; done
# check() { code=$(curl -s -o /tmp/jp-page -w '%{http_code}' "http://localhost:4329$1"); if [ "$code" = 200 ] && grep -q "$2" /tmp/jp-page; then echo "PASS | $1 → 200, contains “$2”"; else echo "FAIL | $1 → $code"; fi; }
IMG=$(grep -oE '/media/[a-z0-9-]+-[0-9]+\.[0-9a-f]{8}\.avif' dist/index.html | sed -n 1p || true)
read -r CODE TYPE SIZE <<< "$(curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}' "http://localhost:4329$IMG")" 
[ "$CODE" = 200 ] && [ "$TYPE" = image/avif ] && echo "PASS | hero image $IMG → 200 image/avif, $SIZE bytes" || echo "FAIL | $IMG → $CODE $TYPE"
kill $PREVIEW 2>/dev/null || true

if grep -q '^FAIL' _work/neon-setup.log _work/neon-finish.log; then echo "Some checks failed — nothing committed."; exit 1; fi

step "6 · report"
{ echo "# Neon setup — verification ($(date '+%d %b %Y %H:%M'))"; echo
  echo "Run by \`scripts/neon-setup.sh\` on the Mac. Project divine-mountain-77510283, branch production."; echo; echo '```'
  grep -hE '^(PASS|FAIL)|pass /|imported [0-9]+ documents|content: pulled|applied |problems' _work/neon-setup.log _work/neon-finish.log
  echo '```'; } > docs/neon-verification.md
cat docs/neon-verification.md

step "7 · commit to staging and push"
git rm -r -q --cached --ignore-unmatch scripts/__pycache__
git add -A
if git diff --cached | grep -qE 'napi_[A-Za-z0-9]{8}|postgres(ql)?://[^:/@ ]+:[^@ ]+@'; then
  git reset -q; echo "STOP: a staged file contains a Neon key or a database password — nothing committed."; git status --short; exit 1
fi
git status --short | head -60
git commit -q -F - <<'MSG'
Connect Neon: content store, build-time pull, live verification

- neon init/deploy: project divine-mountain-77510283, branch production (neon.ts, .neon)
- db: migrations, push/pull/verify scripts; build pulls the published snapshot from Neon
- src/content is now the last published snapshot (drafts live only in Neon)
- docs: neon-verification.md, README, decisions-and-gaps

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CQo8LgKF4qLQ3UWG8VUvUy
MSG
git log --oneline -3
git push -u origin staging
echo; echo "NEON SETUP FINISHED"
