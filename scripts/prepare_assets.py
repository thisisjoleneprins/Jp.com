#!/usr/bin/env python3
"""Derive the selected public images from the read-only asset root — high quality, small, cache-safe.

Usage:  JP_ASSET_ROOT="…/JP Website" python3 scripts/prepare_assets.py [--only <id-prefix> ...] [--jobs N]
Reads:  scripts/assets.config.json (site, gallery, media) + scripts/assets.stories.json (story images)
Writes: public/media/<id>-<w>.<hash8>.{avif,webp,jpg}   and   src/content/assets/assets.json
        (entries for ids not processed are kept; the hero video/overlay come from scripts/derive_gateway.py)

Per image: AVIF (primary, ~50-70% smaller than JPEG) and WebP across a width ladder, one progressive JPEG (≤1200 px)
as the legacy fallback; the ladder goes up to
`maxWidth` (never upscaled past the source), a dominant colour placeholder, and content-hashed file names so
the CDN can cache every file for a year (`vercel.json`). Requires Pillow ≥ 11.3 (AVIF), pillow-heif for HEIC.
"""
import hashlib, io, json, os, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageCms, ImageOps
try:
    import pillow_heif; pillow_heif.register_heif_opener()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(os.environ.get("JP_ASSET_ROOT", Path.home() / "Library/Mobile Documents/com~apple~CloudDocs/JP Website"))
OUT = ROOT / "public/media"; OUT.mkdir(parents=True, exist_ok=True)
MANIFEST = ROOT / "src/content/assets/assets.json"
LADDER = [480, 800, 1200, 1600, 2000, 2400]
QUALITY = {"avif": 58, "webp": 80, "jpg": 82}

def ladder(src_w, max_w):
    top = min(src_w, max_w)
    return [w for w in LADDER if w < top * 0.92] + [top]

SRGB = ImageCms.createProfile("sRGB")

def to_srgb(im):
    """Colour-manage into sRGB (print CMYK covers, Display-P3 phone photos) and drop embedded profiles,
    so every derivative is small and renders the same colours in every browser."""
    icc = im.info.get("icc_profile")
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            im = ImageCms.profileToProfile(im, src, SRGB, outputMode="RGB", renderingIntent=ImageCms.Intent.PERCEPTUAL)
        except Exception:
            im = im.convert("RGB")
    else:
        im = im.convert("RGB")
    im.info.pop("icc_profile", None); im.info.pop("exif", None)
    return im

def crop_aspect(im, aw, ah):
    w, h = im.size
    if w / h > aw / ah:
        nw = round(h * aw / ah); x = (w - nw) // 2; return im.crop((x, 0, x + nw, h))
    nh = round(w * ah / aw); y = (h - nh) // 2; return im.crop((0, y, w, y + nh))

def encode(im, fmt):
    b = io.BytesIO()
    if fmt == "avif": im.save(b, "AVIF", quality=QUALITY["avif"], speed=6)
    elif fmt == "webp": im.save(b, "WEBP", quality=QUALITY["webp"], method=6)
    else: im.convert("RGB").save(b, "JPEG", quality=QUALITY["jpg"], optimize=True, progressive=True)
    return b.getvalue()

def process(a):
    p = SRC / a["source"]
    if not p.exists(): return {"missing": a["source"], "id": a["id"]}
    im = to_srgb(ImageOps.exif_transpose(Image.open(p)))
    if "crop" in a:
        x0, y0, x1, y1 = a["crop"]; w, h = im.size
        im = im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)))
    if "aspect" in a: im = crop_aspect(im, *a["aspect"])
    max_w = a.get("maxWidth") or max(a.get("widths", [im.width]))
    widths = ladder(im.width, max_w)
    sources = {"avif": [], "webp": [], "jpg": []}
    # AVIF + WebP get the full ladder (>99% of browsers); JPEG is a single ≤1200 px fallback (and the og:image).
    jpg_w = max([w for w in widths if w <= 1200] or [widths[0]])
    for w in widths:
        r = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        for fmt in (("avif", "webp", "jpg") if w == jpg_w else ("avif", "webp")):
            data = encode(r, fmt); h = hashlib.sha1(data).hexdigest()[:8]
            name = f"{a['id']}-{w}.{h}.{fmt}"
            if not (OUT / name).exists(): (OUT / name).write_bytes(data)
            sources[fmt].append([w, f"/media/{name}"])
    sizes = lambda f: sum((OUT / u.split("/")[-1]).stat().st_size for _, u in sources[f])
    if sizes("avif") > sizes("webp") * 1.15: sources.pop("avif")   # rare: flat/grainy images where AVIF loses
    c = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    e = {"id": a["id"], "kind": "image", "src": sources["jpg"][-1][1], "width": widths[-1],
         "height": round(im.height * widths[-1] / im.width), "color": "#%02x%02x%02x" % c,
         "sources": sources, "alt": a["alt"]}
    if a.get("credit"): e["credit"] = a["credit"]
    return e

if __name__ == "__main__":
    cfg = json.loads((ROOT / "scripts/assets.config.json").read_text())
    images = list(cfg["images"])
    sp = ROOT / "scripts/assets.stories.json"
    if sp.exists(): images += json.loads(sp.read_text())
    only = sys.argv[sys.argv.index("--only") + 1:] if "--only" in sys.argv else None
    if only: only = [o for o in only if not o.startswith("--")]
    jobs = int(sys.argv[sys.argv.index("--jobs") + 1]) if "--jobs" in sys.argv else os.cpu_count()
    todo = [a for a in images if only is None or any(a["id"].startswith(o) for o in only)]
    previous = {e["id"]: e for e in json.loads(MANIFEST.read_text())} if MANIFEST.exists() else {}
    with ProcessPoolExecutor(max_workers=jobs) as ex:
        results = {r["id"]: r for r in ex.map(process, todo)}
    missing = [r["missing"] for r in results.values() if "missing" in r]
    out = []
    for a in images:
        r = results.get(a["id"])
        if r and "missing" not in r: out.append(r); print("image", a["id"], [w for w, _ in r["sources"]["jpg"]], flush=True)
        elif a["id"] in previous: out.append(previous[a["id"]])
    # keep entries produced by other scripts (scripts/derive_gateway.py: hero clip, overlay, poster)
    configured = {a["id"] for a in images}
    out += [e for e in previous.values() if e["id"] not in configured]
    MANIFEST.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    if missing:
        print("MISSING SOURCES (content using them stays unpublished):", *missing, sep="\n  ", file=sys.stderr); sys.exit(1)
