#!/usr/bin/env python3
"""Decode paragraph roles from an Apple Pages (IWA) document: per paragraph, its paragraph-style name
and whether its characters are bold/italic (from paragraph style, its parents and character runs)."""
import os, zipfile
from iwork_text import unframe, archives, fields, varint

def _load(path):
    files = {}
    if os.path.isdir(path):
        z = zipfile.ZipFile(os.path.join(path, 'Index.zip'))
    else:
        z = zipfile.ZipFile(path)
    for n in z.namelist():
        if n.endswith('.iwa'):
            try: files[n] = unframe(z.read(n))
            except Exception: pass
    objs = {}
    for n, raw in files.items():
        try:
            for ident, typ, body in archives(raw): objs[ident] = (typ, body)
        except Exception: pass
    return objs

def f(body, num, wire=None):
    return [v for fn, w, v in fields(body) if fn == num and (wire is None or w == wire)]

def ref_id(b):
    v = f(b, 1); return v[0] if v else None

def table(b):
    out = []
    for e in f(b, 1, 2):
        ci = f(e, 1, 0); ob = f(e, 2, 2)
        out.append((ci[0] if ci else 0, ref_id(ob[0]) if ob else None))
    return out

def style_info(objs, sid, depth=0):
    """name, bold, italic for a paragraph/character style id (inheriting from parent)."""
    if sid is None or sid not in objs or depth > 8: return (None, None, None)
    typ, body = objs[sid]
    sup = f(body, 1, 2); name = parent = None
    if sup:
        nm = f(sup[0], 1, 2); name = nm[0].decode('utf8', 'replace') if nm else None
        pr = f(sup[0], 3, 2); parent = ref_id(pr[0]) if pr else None
    bold = italic = None
    cp = f(body, 11, 2)
    if cp:
        b = f(cp[0], 1, 0); i = f(cp[0], 2, 0)
        bold = bool(b[0]) if b else None; italic = bool(i[0]) if i else None
    if parent:
        pn, pb, pi = style_info(objs, parent, depth + 1)
        name = name or pn
        bold = pb if bold is None else bold; italic = pi if italic is None else italic
    return (name, bold, italic)

def paragraphs(path):
    objs = _load(path)
    best = None
    for sid, (typ, body) in objs.items():
        if typ == 2001:
            t = f(body, 3, 2)
            if t:
                text = b''.join(t).decode('utf8', 'replace')
                if not best or len(text) > len(best[1]): best = (body, text)
    body, text = best
    pstyles = table(f(body, 5, 2)[0]) if f(body, 5, 2) else []
    cstyles = table(f(body, 8, 2)[0]) if f(body, 8, 2) else []  # field 8 = table_char_style
    # character index -> paragraph boundaries (Pages paragraph separator is U+2029 or \n)
    paras, start = [], 0
    for i, ch in enumerate(text + '\u2029'):
        if ch in '\u2029\u2028\n':
            paras.append((start, i)); start = i + 1
    def style_at(tbl, idx):
        # entries without an object reference mean "no override" (stylesheet default body style)
        cur = None
        for ci, sid in tbl:
            if ci <= idx: cur = sid
            else: break
        return cur
    out = []
    for s, e in paras:
        raw = text[s:e]
        txt = raw.replace('￼', '').strip()
        if not txt: continue
        pname, pbold, pital = style_info(objs, style_at(pstyles, s))
        # bold coverage across character runs
        boldc = italc = 0
        for k in range(s, e):
            if raw[k - s].isspace(): continue
            cid = style_at(cstyles, k)
            _, cb, ci = style_info(objs, cid) if cid else (None, None, None)
            if (cb if cb is not None else pbold): boldc += 1
            if (ci if ci is not None else pital): italc += 1
        n = max(1, sum(1 for c in raw if not c.isspace()))
        out.append({'text': txt, 'pstyle': pname, 'bold': boldc / n > 0.85, 'italic': italc / n > 0.85,
                    'has_attachment': '￼' in raw})
    return out

if __name__ == '__main__':
    import sys
    for p in paragraphs(sys.argv[1]):
        print(f"{(p['pstyle'] or '-')[:18]:18} {'B' if p['bold'] else ' '}{'I' if p['italic'] else ' '}{'@' if p['has_attachment'] else ' '} {p['text'][:100]}")
