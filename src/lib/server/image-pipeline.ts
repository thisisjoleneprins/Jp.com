/**
 * Upload processing (milestone 3B), matching scripts/prepare_assets.py: validate the real file content, orient,
 * convert to sRGB and strip metadata, optional crop to a shape around the focus point, then AVIF + WebP width
 * ladders and one progressive JPEG, all content-hashed. Nothing is stored until every variant succeeded.
 */
import sharp from 'sharp';
import { createHash } from 'node:crypto';

export const MAX_UPLOAD_BYTES = 4_400_000; // Vercel functions accept request bodies up to 4.5 MB; the Studio downsizes in the browser first
const LADDER = [480, 800, 1200, 1600, 2000, 2400];
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'heif', 'avif']);

export class UploadError extends Error {}

export interface Processed {
  width: number; height: number; color: string;
  sources: { avif?: [number, string][]; webp: [number, string][]; jpg: [number, string][] };
  src: string;
  files: { key: string; body: Buffer; contentType: string }[];
}

export async function processImage(input: Buffer, opts: { assetId: string; aspect?: [number, number]; focus?: { x: number; y: number } }): Promise<Processed> {
  if (input.length > MAX_UPLOAD_BYTES) throw new UploadError('This file is too large. Please use an image under 4 MB (the Studio normally shrinks photos for you).');
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try { meta = await sharp(input, { failOn: 'error', limitInputPixels: 120_000_000 }).metadata(); }
  catch { throw new UploadError('This file isn’t an image the Studio can read. Use a JPEG, PNG, WebP or AVIF photo.'); }
  if (!meta.format || !ACCEPTED.has(meta.format)) throw new UploadError(`“${meta.format ?? 'unknown'}” files aren’t supported. Use a JPEG, PNG, WebP or AVIF photo.`);
  if ((meta.pages ?? 1) > 1 && meta.format !== 'heif') throw new UploadError('Animated images aren’t supported. Use a still photo.');
  const rotated = sharp(input, { failOn: 'error' }).rotate();
  const { data: oriented, info } = await rotated.toColourspace('srgb').toBuffer({ resolveWithObject: true });
  let w = info.width, h = info.height;
  if (Math.min(w, h) < 400) throw new UploadError(`This image is only ${w}×${h} pixels. Use one at least 800 pixels wide so it stays sharp.`);
  let base = sharp(oriented);
  if (opts.aspect) {
    const [aw, ah] = opts.aspect, target = aw / ah;
    const fx = (opts.focus?.x ?? 50) / 100, fy = (opts.focus?.y ?? 50) / 100;
    let cw = w, ch = h;
    if (w / h > target) cw = Math.round(h * target); else ch = Math.round(w / target);
    const left = Math.min(w - cw, Math.max(0, Math.round(fx * w - cw / 2))), top = Math.min(h - ch, Math.max(0, Math.round(fy * h - ch / 2)));
    base = sharp(await base.extract({ left, top, width: cw, height: ch }).toBuffer());
    w = cw; h = ch;
  }
  const master = await base.toBuffer();
  const { dominant } = await sharp(master).stats();
  const color = '#' + [dominant.r, dominant.g, dominant.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  const widths = [...new Set([...LADDER.filter((x) => x < w), Math.min(w, 2400)])].sort((a, b) => a - b);
  const files: Processed['files'] = [];
  const name = (width: number, ext: string, body: Buffer) => `${opts.assetId}/${opts.assetId}-${width}.${createHash('sha1').update(body).digest('hex').slice(0, 8)}.${ext}`;
  const out = { avif: [] as [number, string][], webp: [] as [number, string][], jpg: [] as [number, string][] };
  let avifBytes = 0, webpBytes = 0;
  for (const width of widths) {
    const resized = sharp(master).resize({ width, withoutEnlargement: true });
    const webp = await resized.clone().webp({ quality: 80, effort: 5 }).toBuffer();
    const avif = await resized.clone().avif({ quality: 58, effort: 3 }).toBuffer();
    for (const [ext, body, list, type] of [['webp', webp, out.webp, 'image/webp'], ['avif', avif, out.avif, 'image/avif']] as const) {
      const key = name(width, ext, body); files.push({ key, body, contentType: type }); list.push([width, `/m/${key}`]);
    }
    webpBytes += webp.length; avifBytes += avif.length;
  }
  const jw = Math.min(w, 1200);
  const jpg = await sharp(master).resize({ width: jw, withoutEnlargement: true }).jpeg({ quality: 82, progressive: true, mozjpeg: true }).toBuffer();
  const jkey = name(jw, 'jpg', jpg); files.push({ key: jkey, body: jpg, contentType: 'image/jpeg' }); out.jpg.push([jw, `/m/${jkey}`]);
  const keepAvif = avifBytes <= webpBytes * 1.15;
  return {
    width: w, height: h, color, src: `/m/${jkey}`,
    sources: keepAvif ? out : { webp: out.webp, jpg: out.jpg },
    files: keepAvif ? files : files.filter((f) => !f.key.endsWith('.avif')),
  };
}
