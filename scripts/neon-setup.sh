#!/usr/bin/env bash
# One-time Neon setup for joleneprins.com, run on the Mac from the project root:  bash scripts/neon-setup.sh
# Links the Neon project, provisions Postgres, imports the content, builds from Neon and smoke-tests the result.
# Everything it prints is also saved to _work/neon-setup.log.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p _work; exec > >(tee _work/neon-setup.log) 2>&1
step() { printf '\n==== %s ====\n' "$*"; }

step "0 · tools"; node -v; npm -v; git --version
git fetch -q origin
if [ "$(git branch --show-current)" != staging ]; then git switch staging 2>/dev/null || git switch -c staging --track origin/staging; fi
echo "on branch: $(git branch --show-current)"
npm ci --no-audit --no-fund   # fresh, Mac-native node_modules

step "1 · Neon CLI"
if npm i -g neon@latest --no-audit --no-fund >/dev/null 2>&1 && command -v neon >/dev/null; then NEON=(neon); else echo "global install failed — using npx"; NEON=(npx -y neon@latest); fi
"${NEON[@]}" --version
if ! "${NEON[@]}" me >/dev/null 2>&1; then echo ">>> Finish the Neon sign-in in your browser"; "${NEON[@]}" login; fi
"${NEON[@]}" me

step "2 · neon init"
"${NEON[@]}" init -y --org-id org-calm-fire-42134329 --project-id divine-mountain-77510283 --branch production --services postgres

step "3 · neon deploy"
"${NEON[@]}" deploy
for f in .env .env.local; do [ -f "$f" ] && echo "$f defines: $(grep -oE '^[A-Z_]+=' "$f" | tr -d '=' | tr '\n' ' ')"; done
npm install --no-audit --no-fund   # picks up anything neon init added to package.json

step "4 · schema + content import"
npm run db:migrate
npm run db:push
npm run db:verify

step "5 · build from Neon"
npm run check
npm run build 2>&1 | tee _work/neon-build.log | grep -E "content:|error|Complete!"
grep -q "pulled published snapshot from neon" _work/neon-build.log && echo "PASS | build pulled its content from Neon"

step "5 · start the site and test it"
npx astro preview --port 4329 >/dev/null 2>&1 & PREVIEW=$!
trap 'kill $PREVIEW 2>/dev/null || true' EXIT
for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:4329/ && break; sleep 1; done
check() { code=$(curl -s -o /tmp/jp-page -w '%{http_code}' "http://localhost:4329$1"); if [ "$code" = 200 ] && grep -q "$2" /tmp/jp-page; then echo "PASS | $1 → 200, contains “$2”"; else echo "FAIL | $1 → $code"; fi; }
check / "Jolene"
check /blog/ "Eavesdropping"
check /blog/eavesdropping/ "Eavesdropping"
check /blog/a-gap-year-after-40/ "Gap"
check /media/ "Business"
check /coaching/ "oaching"
IMG=$(grep -oE '/media/[a-z0-9-]+-[0-9]+\.[0-9a-f]{8}\.avif' dist/index.html | sed -n 1p || true)
read -r CODE TYPE SIZE <<< "$(curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}' "http://localhost:4329$IMG")" 
[ "$CODE" = 200 ] && [ "$TYPE" = image/avif ] && echo "PASS | hero image $IMG → 200 image/avif, $SIZE bytes" || echo "FAIL | $IMG → $CODE $TYPE"
kill $PREVIEW 2>/dev/null || true

if grep -q '^FAIL' _work/neon-setup.log; then echo "Some checks failed — nothing committed."; exit 1; fi

step "6 · report"
{ echo "# Neon setup — verification ($(date '+%d %b %Y %H:%M'))"; echo
  echo "Run by \`scripts/neon-setup.sh\` on the Mac. Project divine-mountain-77510283, branch production."; echo; echo '```'
  grep -E '^(PASS|FAIL)|pass /|imported [0-9]+ documents|content: pulled|applied |problems' _work/neon-setup.log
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
