#!/usr/bin/env python3
"""Stage an English story from its Pages source into staging/ (never into src/content).

Usage:  python3 scripts/import_story.py <id> [<id> ...]      (ids from scripts/stories.manifest.json)
Env:    JP_ASSET_ROOT  (defaults to the iCloud JP Website folder)

What it does
  * reads the Pages body storage with its paragraph/character styles (scripts/pages_styles.py)
  * strips only structural labels (Title:/Subhead:/Content:/Keywords…/Date written…), recording each drop
  * assigns roles: heading, quote (pull quote), paragraph, footnotes; manifest `roles` overrides win
  * keeps the wording and paragraph breaks of the Pages file (Word copies differ only in breaks; checked)
  * writes staging/stories/<id>.json  (status: draft) and staging/reports/<id>.md (proof report)
  * proof = word-for-word equality between source text (minus recorded drops) and output text,
            plus a Word comparison when a .docx exists. Promotion refuses a story whose proof failed.
Nothing in src/content is touched; use scripts/promote_story.py after reading the report.
"""
import json, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from pages_styles import paragraphs
from story_sources import docx_paragraphs, norm

ROOT = Path(__file__).resolve().parent.parent
MAN = json.loads((ROOT / 'scripts/stories.manifest.json').read_text())
SRC = Path(os.environ.get('JP_ASSET_ROOT', Path.home() / 'Library/Mobile Documents/com~apple~CloudDocs/JP Website'))
STAGE = ROOT / 'staging'

LABEL = re.compile(r'^(Title|Subhead|Content)\s*[:\-]?\s*', re.I)
TERMINAL = re.compile(r'[.!?;:,…]["”’\']?$')
QUOTE_OPEN = '“"‘\''

def words(s): return norm(s).split()

def credit_from_name(name):
    m = re.search(r'Credits?[:_ ]?\s*(?:©\s*)?(.+?)(?:\s*\|\s*Dreamstime\.com)?\s*(?:_IN|_NL)?\s*$', Path(name).stem)
    if not m: return None
    c = m.group(1).strip(' _')
    c = re.sub(r'_?iStock-\d+.*$', '', c).strip(' _')
    c = re.sub(r'^\d+\s+', '', c).replace('©', '').strip()  # dreamstime numeric id, copyright sign
    c = c.replace('patreon.com:_', 'patreon.com/').replace('_', ' ').strip()
    c = re.sub(r'jpg$', '', c).strip()
    if re.fullmatch(r'jolene ?prins', c, re.I): return 'Jolene Prins'
    agency = 'Dreamstime' if 'dreamstime' in name.lower() else ('iStock' if 'istock' in name.lower() else None)
    return f'{c} / {agency}' if agency else c

def _n(s): return re.sub(r'[^a-z0-9 ]', '', norm(s).lower()).strip()

def classify(text, bold, italic, nxt, repeated):
    """Role of a standalone paragraph. Evidence, in order:
    1. double-quoted line set in bold/italic -> pull quote
    2. short line whose wording is repeated in the next paragraphs -> excerpted subhead (heading);
       the article export sets these as serif headings
    3. bold short line -> heading
    4. short line without closing punctuation that leads a paragraph -> heading
    otherwise paragraph (dialogue, one-line paragraphs)."""
    t = text.strip(); tt = t.rstrip()
    dq = tt[:1] in '“"' and tt[-1:] in '”"“'
    if dq and (bold or italic) and len(tt) > 30: return 'quote'
    if repeated and len(tt) <= 130 and nxt is not None: return 'heading'
    if bold and len(tt) <= 130 and not dq: return 'heading'
    inner = tt.strip(QUOTE_OPEN + '”’“')
    sq = tt[:1] in '‘\'' and tt[-1:] in '’\''
    if sq and len(tt) <= 70 and not TERMINAL.search(inner) and nxt is not None: return 'heading'
    if not bold and len(tt) <= 80 and not TERMINAL.search(tt) and not (dq or sq) and nxt is not None: return 'heading'
    return 'paragraph'

def build(entry):
    src = SRC / MAN['base'] / entry['folder'] / entry['source']
    paras = paragraphs(str(src))
    drops, title, subtitle = [], None, None
    body = []
    i = 0
    # --- structural labels at the top -------------------------------------------------
    while i < len(paras):
        t = paras[i]['text']
        if re.match(r'^Keywords\s*/\s*topics', t, re.I) or re.match(r'^Date written:', t, re.I):
            drops.append((t, 'working label')); i += 1; continue
        if re.match(r'^Title\s*[:\-]', t, re.I) and title is None:
            title = LABEL.sub('', t, count=1).strip(); drops.append((t[: len(t) - len(title)].strip(), 'label')); i += 1; continue
        if re.match(r'^Subhead\s*[:\-]?\s+', t, re.I) and subtitle is None:
            subtitle = LABEL.sub('', t, count=1).strip(); drops.append((t[: len(t) - len(subtitle)].strip(), 'label')); i += 1; continue
        if re.fullmatch(r'Content\s*:?', t, re.I):
            drops.append((t, 'label')); i += 1; continue
        if title is None and entry.get('titleFromFirst'):
            title = t; i += 1
            if entry.get('subtitleFromSecond', True) and i < len(paras) and len(paras[i]['text']) < 110 and not re.search(r'[.!?]$', paras[i]['text'].rstrip('”’')) :
                subtitle = paras[i]['text']; i += 1
            elif i < len(paras) and len(paras[i]['text']) < 110 and paras[i]['text'].endswith('.') and entry.get('subtitleFromSecond'):
                subtitle = paras[i]['text']; i += 1
            continue
        break
    rest = paras[i:]
    # --- footnotes ------------------------------------------------------------------------
    notes = []
    for k, p in enumerate(rest):
        if re.fullmatch(r'_{10,}', p['text']):
            drops.append((p['text'], 'footnote separator rule'))
            notes = [q['text'] for q in rest[k + 1:]]
            rest = rest[:k]
            break
    overrides = entry.get('roles', {})
    for k, p in enumerate(rest):
        t = p['text']
        for a, b in entry.get('markers', {}).items(): t = t.replace(a, b)
        key = _n(p['text'])[:50]
        repeated = len(key) >= 12 and any(key in _n(q['text']) for j, q in enumerate(rest) if j != k and k - 2 <= j <= k + 3)
        role = overrides.get(p['text'][:60]) or classify(t, p['bold'], p['italic'], rest[k + 1] if k + 1 < len(rest) else None, repeated)
        if role == 'drop': drops.append((t, 'manifest override')); continue
        body.append({'type': role, 'text': t})
    sup = str.maketrans('123456789', '¹²³⁴⁵⁶⁷⁸⁹')
    # footnote numbers are set as superscripts (typography only; recorded in the report)
    notes_out = [re.sub(r'^(\d)', lambda m: m.group(1).translate(sup), n) for n in notes]
    if notes_out: body.append({'type': 'notes', 'items': notes_out, '_raw': notes})
    if entry.get('title'): title = entry['title']
    return src, paras, title, subtitle, body, drops

def asset_entries(entry):
    imgs = entry.get('images', {}); out = []
    base = f"{MAN['base']}{entry['folder']}/"
    def add(role, rel, widths, credit=None, aspect=None):
        e = {'id': f"story-{entry['id']}-{role}", 'source': base + rel, 'widths': widths}
        c = credit or credit_from_name(rel)
        if c: e['credit'] = c
        out.append(e)
    if imgs.get('main'): add('main', imgs['main'], [960, 1600], imgs.get('mainCredit'))
    if imgs.get('card') and imgs.get('card') != imgs.get('main'): add('card', imgs['card'], [730], imgs.get('mainCredit'))
    if imgs.get('portrait'): add('portrait', imgs['portrait'], [591], imgs.get('portraitCredit'))
    for n, rel in enumerate(imgs.get('inline', []), 1): add(f'inline-{n}', rel, [1060, 2120])
    return out

def place_figures(body, inline_ids):
    if not inline_ids: return body
    groups = [inline_ids[:2]] + ([inline_ids[2:]] if len(inline_ids) > 2 else [])
    heads = [k for k, b in enumerate(body) if b['type'] == 'heading']
    textual = [k for k, b in enumerate(body) if b['type'] in ('paragraph', 'quote')]
    # layout rule (not source-backed): first figure before the 2nd heading, else after ~40% of paragraphs
    spots = []
    if len(heads) >= 2: spots.append(heads[1])
    else: spots.append(textual[max(1, int(len(textual) * 0.4))] if textual else len(body))
    if len(groups) > 1:
        spots.append(heads[-1] if len(heads) >= 3 and heads[-1] > spots[0] else textual[max(2, int(len(textual) * 0.75))])
    for g, at in sorted(zip(groups, spots), key=lambda x: -x[1]):
        body.insert(at, {'type': 'figure', 'layout': 'pair' if len(g) == 2 else 'single', 'images': g})
    return body

def main(ids):
    by_id = {e['id']: e for e in MAN['stories']}
    (STAGE / 'stories').mkdir(parents=True, exist_ok=True); (STAGE / 'reports').mkdir(parents=True, exist_ok=True); (STAGE / 'assets').mkdir(parents=True, exist_ok=True)
    for sid in ids:
        e = by_id[sid]
        if e.get('existing'):
            print(f'{sid}: existing story – not re-imported'); continue
        src, paras, title, subtitle, body, drops = build(e)
        assets = asset_entries(e)
        inline_ids = [a['id'] for a in assets if '-inline-' in a['id']]
        body = place_figures(body, inline_ids)
        first = next(b['text'] for b in body if b['type'] == 'paragraph')
        sents = re.split(r'(?<=[.!?])\s+', first)
        excerpt = sents[0] if len(sents[0]) > 140 or len(sents) == 1 else sents[0] + ' ' + sents[1]
        story = {'id': sid, 'slug': sid, 'status': 'draft', 'order': e['order'], 'collection': e['collection'], 'title': title}
        if subtitle: story['subtitle'] = subtitle
        story.update({'excerpt': excerpt, 'author': 'jolene-prins', 'mainImage': f'story-{sid}-main'})
        if any(a['id'].endswith('-card') for a in assets): story['cardImage'] = f'story-{sid}-card'
        if any(a['id'].endswith('-portrait') for a in assets): story['portraitImage'] = f'story-{sid}-portrait'
        story['body'] = body
        story['source'] = {'path': f"{MAN['base']}{e['folder']}/{e['source']}", 'language': 'en', 'sourceTitle': title}
        # ---- proof: words in == words out (+ drops) ----
        src_words = [w for p in paras for w in words(p['text'])]
        out_text = [title or '', subtitle or ''] + [b.get('text', '') for b in body] + [i for b in body if b['type'] == 'notes' for i in b['_raw']]
        for a, bmark in e.get('markers', {}).items(): out_text = [t.replace(bmark, a) for t in out_text]
        for b in body: b.pop('_raw', None)
        drop_words = [w for d, _ in drops if not d.startswith('(') for w in words(d)]
        out_words = [w for t in out_text for w in words(t)]
        ok = sorted(src_words) == sorted(out_words + drop_words)
        # order check: output words must appear in source order once drops are removed
        it = iter(src_words); in_order = all(any(w == s for s in it) for w in out_words)
        docx_note = 'no Word copy'
        if e.get('docx'):
            dw = [w for p in docx_paragraphs(SRC / MAN['base'] / e['folder'] / e['docx']) for w in words(p['text'])]
            docx_note = 'Word text identical (word for word)' if ' '.join(dw).replace(' ', '') == ' '.join(src_words).replace(' ', '') else 'Word text DIFFERS – inspect'
        passed = ok and in_order and 'DIFFERS' not in docx_note
        out = STAGE / 'stories' / f'{sid}.json'
        out.write_text(json.dumps(story, indent=2, ensure_ascii=False) + '\n')
        (STAGE / 'assets' / f'{sid}.json').write_text(json.dumps(assets, indent=2, ensure_ascii=False) + '\n')
        roles = '\n'.join(f"- **{b['type']}**: {b.get('text', ', '.join(b.get('images', b.get('items', []))))[:110]}" for b in body if b['type'] != 'paragraph')
        rep = [f'# Proof · {title}', '', f'- Source: `{story["source"]["path"]}`', f'- Proof: **{"PASS" if passed else "FAIL"}** · words in {len(src_words)} = out {len(out_words)} + dropped labels {len(drop_words)} · order preserved: {in_order}', f'- {docx_note}',
               f'- Opening: {body[0].get("text", "")[:120]}', f'- Closing: {[b for b in body if b["type"] == "paragraph"][-1]["text"][-120:]}', '', '## Dropped', *[f'- `{d}` ({r})' for d, r in drops], '', '## Non-paragraph blocks', roles, '', '## Images',
               *[f"- `{a['id']}` ← `{a['source'].split('/')[-1]}`" + (f" · credit: {a['credit']}" if a.get('credit') else ' · no credit recorded') for a in assets]]
        (STAGE / 'reports' / f'{sid}.md').write_text('\n'.join(rep) + '\n')
        print(f"{sid}: {'PASS' if passed else 'FAIL'} · {len(body)} blocks · {sum(b['type']=='heading' for b in body)} headings · {sum(b['type']=='quote' for b in body)} quotes · notes {sum(len(b.get('items',[])) for b in body if b['type']=='notes')} · {docx_note}")

if __name__ == '__main__':
    main(sys.argv[1:] or [e['id'] for e in MAN['stories']])
