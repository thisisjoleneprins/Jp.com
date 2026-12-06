#!/usr/bin/env python3
"""Readers for story sources: Apple Pages (IWA) storages and Word .docx paragraphs (with bold/style flags)."""
import re, zipfile, html
from pathlib import Path
from iwork_text import texts

def pages_storages(path):
    """All body-text storages (type 2001) in reading order, as lists of paragraphs."""
    out = []
    for name, ident, typ, t in texts(str(path)):
        if typ != 2001: continue
        t = t.replace(' ', '\n').replace(' ', '\n').replace('￼', '')
        paras = [p.strip() for p in t.split('\n')]
        paras = [p for p in paras if p]
        if paras and paras != ['Footer']: out.append({'file': name, 'id': ident, 'paras': paras})
    return out

def docx_paragraphs(path):
    z = zipfile.ZipFile(path); x = z.read('word/document.xml').decode('utf8')
    out = []
    for p in re.findall(r'<w:p[ >].*?</w:p>', x, re.S):
        style = re.search(r'<w:pStyle w:val="([^"]+)"', p)
        runs = re.findall(r'<w:r[ >].*?</w:r>', p, re.S)
        text = ''; bold_chars = 0; ital_chars = 0
        for r in runs:
            t = ''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', r))
            t += '\t' * len(re.findall(r'<w:tab/>', r))
            t = html.unescape(t)
            b = re.search(r'<w:b(?: w:val="(?:1|true)")?/>', r) is not None and '<w:b w:val="0"/>' not in r
            i = re.search(r'<w:i(?: w:val="(?:1|true)")?/>', r) is not None
            text += t; bold_chars += len(t.strip()) if b else 0; ital_chars += len(t.strip()) if i else 0
        s = text.strip()
        if s:
            out.append({'text': s, 'style': style.group(1) if style else None,
                        'bold': bold_chars >= len(s.replace(' ', '')) * 0.9 if s else False,
                        'italic': ital_chars >= len(s.replace(' ', '')) * 0.9 if s else False})
    return out

def norm(s):
    s = s.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
    s = s.replace('–', '-').replace('—', '-').replace(' ', ' ').replace('\t', ' ')
    return re.sub(r'\s+', ' ', s).strip()
