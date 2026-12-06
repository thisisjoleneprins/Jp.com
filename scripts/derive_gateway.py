#!/usr/bin/env python3
"""G1 · Derive the moving hero from the flattened composite (Home/Images/Landing page image/4.jpg).

The composite has no layers. We segment the arch opening (warm carved stone vs. sky) row by row, from the apex
down to where the lavender bed begins, mirror it about the arch centre, open it by 3 px to drop the pale sky halo
on the stone edge, and write the result as an alpha layer. The windmill clip is re-encoded with a 300 px right
offset (the uncovered left strip is filled with a mirrored edge and sits behind opaque stone once the gateway is
in) so the windmill turns inside the arch. Layer and clip share 16:9 + object-fit: cover, so they stay registered
at every width. Reduced motion keeps the original composite still.

Usage:   JP_ASSET_ROOT=... python3 scripts/derive_gateway.py
Outputs (content-hashed, in public/media): home-hero-gateway-{960,1440,1920}.{avif,webp},
         home-hero-windmill-framed-{960,1280}.mp4, home-hero-windmill-framed-poster-{960,1280}.{avif,webp,jpg};
         matching entries in src/content/assets/assets.json
"""
import hashlib, io, json, os, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(os.environ.get('JP_ASSET_ROOT', Path.home() / 'Library/Mobile Documents/com~apple~CloudDocs/JP Website'))
BASE = SRC / 'Website pages/Website pages/01. Home/Images/Landing page image'
OUT = ROOT / 'public/media'; TMP = ROOT / '_work'; TMP.mkdir(exist_ok=True)
SHIFT, CX = 300, 959

def put(data, stem, ext):
    name = f"{stem}.{hashlib.sha1(data).hexdigest()[:8]}.{ext}"
    if not (OUT / name).exists(): (OUT / name).write_bytes(data)
    return f"/media/{name}"

def enc(img, fmt, **kw):
    b = io.BytesIO(); img.save(b, fmt, **kw); return b.getvalue()

# ---- 1. gateway layer ---------------------------------------------------------------------------
im = Image.open(BASE / '4.jpg').convert('RGB'); a = np.asarray(im).astype(int); H, W, _ = a.shape
r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = a.max(-1); mn = a.min(-1); sat = (mx - mn) / (mx + 1)
stone = (r > b + 25) & (r > g + 5) & (sat > 0.25); sky = (b >= r - 5) & (mx > 150)
half = np.zeros(H)
for y in range(H):
    if stone[y, CX - 2:CX + 3].any(): continue
    row = stone[y]
    L = next((x for x in range(CX, 0, -1) if row[max(0, x - 5):x].all()), 0)
    R = next((x for x in range(CX, W) if row[x:x + 5].all()), W)
    half[y] = min(CX - L, R - CX)
top = next(y for y in range(H) if half[y] > 6 and sky[y, CX])
floor = next(y for y in range(int(H * 0.6), H) if stone[y, CX - 200:CX + 200].mean() > 0.5)
hs = half.copy()
for y in range(top, floor):
    w = half[max(top, y - 12):min(floor, y + 13)]; hs[y] = np.median(w[w > 0]) if (w > 0).any() else 0
stable = np.median(hs[int(top + (floor - top) * .45):int(top + (floor - top) * .6)])
for y in range(int(top + (floor - top) * .6), floor): hs[y] = stable
mask = np.zeros((H, W), np.uint8)
for y in range(top, floor):
    if hs[y] > 2: mask[y, int(CX - hs[y]):int(CX + hs[y])] = 255
m = Image.fromarray(mask).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.2))
layer = im.convert('RGBA'); layer.putalpha(Image.fromarray(255 - np.asarray(m)))
overlay = {'avif': [], 'webp': []}
for w in (960, 1440, 1920):
    Lw = layer if w == W else layer.resize((w, round(H * w / W)), Image.LANCZOS)
    overlay['avif'].append([w, put(enc(Lw, 'AVIF', quality=62, speed=6), f'home-hero-gateway-{w}', 'avif')])
    overlay['webp'].append([w, put(enc(Lw, 'WEBP', quality=84, method=6), f'home-hero-gateway-{w}', 'webp')])

# ---- 2. framed windmill clip (two sizes) ---------------------------------------------------------
clips = {'mp4': []}
for w, h, crf in ((960, 540, 30), (1280, 720, 27)):
    tmp = TMP / f'_clip{w}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(BASE / 'iStock-467572222.mp4'), '-an',
                    '-filter_complex', f'[0:v]scale=1920:1080,split[a][b];[b]crop={SHIFT}:1080:0:0,hflip[l];[a]crop={1920 - SHIFT}:1080:0:0[r];[l][r]hstack=inputs=2,scale={w}:{h}[v]',
                    '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-crf', str(crf),
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(tmp)], check=True)
    clips['mp4'].append([w, put(tmp.read_bytes(), f'home-hero-windmill-framed-{w}', 'mp4')])

# ---- 3. poster = first frame ---------------------------------------------------------------------
first = TMP / '_first.png'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(TMP / '_clip1280.mp4'), '-frames:v', '1', str(first)], check=True)
pf = Image.open(first).convert('RGB'); poster = {'avif': [], 'webp': [], 'jpg': []}
for w in (960, 1280):
    q = pf if w == pf.width else pf.resize((w, round(pf.height * w / pf.width)), Image.LANCZOS)
    poster['avif'].append([w, put(enc(q, 'AVIF', quality=58, speed=6), f'home-hero-windmill-framed-poster-{w}', 'avif')])
    poster['webp'].append([w, put(enc(q, 'WEBP', quality=80, method=6), f'home-hero-windmill-framed-poster-{w}', 'webp')])
    poster['jpg'].append([w, put(enc(q, 'JPEG', quality=82, optimize=True, progressive=True), f'home-hero-windmill-framed-poster-{w}', 'jpg')])

# ---- 4. manifest -----------------------------------------------------------------------------------
man_p = ROOT / 'src/content/assets/assets.json'
ids = ('home-hero-gateway', 'home-hero-windmill-framed', 'home-hero-windmill-framed-poster', 'home-hero-windmill')
man = [e for e in json.loads(man_p.read_text()) if e['id'] not in ids]
man += [
    {'id': 'home-hero-gateway', 'kind': 'overlay', 'src': overlay['webp'][-1][1], 'width': 1920, 'height': 1080, 'sources': overlay,
     'alt': 'A carved red Indian gateway framing the view'},
    {'id': 'home-hero-windmill-framed', 'kind': 'video', 'src': clips['mp4'][-1][1], 'width': 1280, 'height': 720, 'sources': clips,
     'poster': poster['jpg'][-1][1], 'alt': 'The sails of a Dutch windmill turning, seen through the gateway'},
    {'id': 'home-hero-windmill-framed-poster', 'kind': 'image', 'src': poster['jpg'][-1][1], 'width': 1280, 'height': 720,
     'color': '#%02x%02x%02x' % pf.resize((1, 1), Image.BOX).getpixel((0, 0)), 'sources': poster, 'alt': 'A Dutch windmill beside a canal'},
]
man_p.write_text(json.dumps(man, indent=2, ensure_ascii=False) + '\n')
print('apex', top, 'floor', floor, '| gateway', [w for w, _ in overlay['avif']], '| clips', [(w, (OUT / u.split('/')[-1]).stat().st_size // 1000) for w, u in clips['mp4']], 'KB')
