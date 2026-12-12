#!/usr/bin/env bash
# Phase 6A · commit the reviewed release candidate to `staging` and push it (run on the Mac, from the project root).
# Stages ONLY the paths listed in scripts/launch/candidate-files.txt (reviewed), never `git add -A`. Refuses secrets
# and local data, shows what will be committed, and asks before committing and before pushing. Touches no database.
set -euo pipefail
cd "$(dirname "$0")/../.."
LIST=scripts/launch/candidate-files.txt
[ "$(git branch --show-current)" = staging ] || { echo "Switch to the staging branch first (git switch staging)."; exit 1; }
git fetch -q origin staging
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/staging)" ] || { echo "Local staging is not the same commit as origin/staging. Review that first (git log --oneline HEAD...origin/staging)."; exit 1; }
FILES=()   # macOS ships bash 3.2 (no mapfile)
while IFS= read -r line; do case "$line" in ''|'#'*) ;; *) FILES+=("$line");; esac; done < "$LIST"
for f in "${FILES[@]}"; do [ -e "$f" ] || { echo "Listed file is missing: $f"; exit 1; }; done
for f in "${FILES[@]}"; do
  [ "$f" = .env.example ] && continue
  case "$f" in .env|.env.*|*.local|.data/*|_work/*|"Claude outputs"/*|.vercel/*|node_modules/*|dist/*) echo "Refusing to commit local/secret path: $f"; exit 1;; esac
done
# Markdown stays local (briefs, notes, README): remove every tracked .md from Git, keep the files on disk.
grep -qxF '*.md' .gitignore || printf '\n# Briefs, notes and docs stay on this Mac, never in the public repository\n*.md\n' >> .gitignore
TRACKED_MD=$(git ls-files '*.md')
[ -n "$TRACKED_MD" ] && git ls-files -z '*.md' | xargs -0 git rm -q --cached --
git add -- "${FILES[@]}" .gitignore
# Real secrets have a body after the prefix, so this pattern never matches its own text (that was a false alarm).
SECRET='re_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}|napi_[A-Za-z0-9]{20,}|postgres(ql)?://[^:/@ ]+:[^@ ]+@|scrypt:[0-9]+:[0-9]+:[0-9]+:[A-Za-z0-9_-]{10,}|vercel_blob_rw_[A-Za-z0-9]{10,}|sk-ant-[A-Za-z0-9_-]{20,}|x-vercel-protection-bypass: [A-Za-z0-9]{20,}'
# grep reads ALL input (no -q): with pipefail, `grep -q` stopping early makes git diff die of SIGPIPE and the check pass.
HITS=$(git diff --cached --name-only | while IFS= read -r f; do git diff --cached -- "$f" | grep '^+' | grep -E "$SECRET" >/dev/null && echo "$f"; done || true)
if [ -n "$HITS" ]; then
  git reset -q; echo "STOP: a staged change looks like a key, password hash, token or database password (values not shown) in:"; echo "$HITS" | sed 's/^/  - /'; echo "Nothing committed."; exit 1
fi
echo "== staged for the 6A candidate"; git diff --cached --stat | tail -60
OTHER=$(git status --porcelain | grep -v '^[AMD] ' || true)
[ -n "$OTHER" ] && { echo "== left out (not in the reviewed list, NOT committed):"; echo "$OTHER"; }
read -r -p "Commit these files to staging? [y/N] " a; [ "$a" = y ] || { git reset -q; echo "Nothing committed."; exit 0; }
git commit -q -F - <<'MSG'
Phase 5 newsletter (5A + 5B) and Phase 6A preview preparation

- Markdown (briefs, notes, README) removed from Git and ignored from now on; the files stay on the Mac
- 5A: footer sign-up with double opt-in, consent record, safe Resend hand-over (migration 0003)
- 5B: Studio -> Newsletter composer, test email, confirmed send/schedule with recovery and story holds (migration 0004)
- 6A: Node 24.x pinned (Vercel would otherwise pick 26.x), functions in Frankfurt (fra1, next to Neon),
  private headers on Studio sign-in redirects, launch runbook (docs/launch-6a.md), isolated preview database helper,
  reviewed-commit script and post-deploy preview check; handoff-5b retired (it wrote to production and used git add -A)
- Verified on Node 24: check 0 errors, build, db 9/9, 3A 75/75, 3B 100/100, 4A 93/93 + 24/24, 5A 138/138 + 45/45,
  5B 118/118 + 50/50, preview-check dry run

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CQo8LgKF4qLQ3UWG8VUvUy
MSG
echo "== candidate commit: $(git rev-parse --short HEAD)"
read -r -p "Push staging to GitHub (this triggers the Vercel preview once the project is linked)? [y/N] " p
[ "$p" = y ] && git push origin staging && echo "pushed $(git rev-parse --short HEAD) to origin/staging" || echo "Not pushed. Push later with: git push origin staging"
