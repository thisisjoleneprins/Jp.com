#!/usr/bin/env python3
"""Promote proofed stories from staging/ into src/content/stories.

Usage: python3 scripts/promote_story.py <id> [<id> ...] [--publish] [--replace]
 * refuses a story whose staging report is not PASS
 * refuses to overwrite an existing story file unless --replace is given
 * refuses unless every image of the story has alt text in scripts/story-alts.json
 * writes status "published" only with --publish (otherwise "draft")
 * merges the story's image entries (with alt text) into scripts/assets.stories.json
Then run: npm run assets -- --only story-<id>   and   npm run check
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
publish, replace = '--publish' in sys.argv, '--replace' in sys.argv
alts = json.loads((ROOT / 'scripts/story-alts.json').read_text())
store_p = ROOT / 'scripts/assets.stories.json'
store = json.loads(store_p.read_text()) if store_p.exists() else []
bad = 0
for sid in args:
    st = ROOT / 'staging/stories' / f'{sid}.json'; rep = ROOT / 'staging/reports' / f'{sid}.md'
    target = ROOT / 'src/content/stories' / f'{sid}.json'
    if not st.exists(): print(f'{sid}: not staged'); bad += 1; continue
    if '**PASS**' not in rep.read_text(): print(f'{sid}: proof did not pass – not promoted'); bad += 1; continue
    if target.exists() and not replace: print(f'{sid}: {target.name} already exists – use --replace deliberately'); bad += 1; continue
    assets = json.loads((ROOT / 'staging/assets' / f'{sid}.json').read_text())
    missing = [a['id'] for a in assets if not alts.get(a['id'], '').strip()]
    if missing: print(f'{sid}: missing alt text for {missing}'); bad += 1; continue
    story = json.loads(st.read_text()); story['status'] = 'published' if publish else 'draft'
    target.write_text(json.dumps(story, indent=2, ensure_ascii=False) + '\n')
    ids = {a['id'] for a in assets}
    store = [e for e in store if e['id'] not in ids] + [{**a, 'alt': alts[a['id']]} for a in assets]
    print(f"{sid}: promoted as {story['status']}")
store_p.write_text(json.dumps(store, indent=2, ensure_ascii=False) + '\n')
sys.exit(1 if bad else 0)
