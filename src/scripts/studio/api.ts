/** Small browser helpers shared by every Studio editor. */
export const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface Res { status: number; json: any }
export async function call(url: string, method = 'GET', body?: unknown): Promise<Res> {
  try {
    const isForm = body instanceof FormData;
    const res = await fetch(url, { method, headers: isForm || body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: isForm ? body : body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  } catch {
    return { status: 0, json: { error: 'No connection to the Studio. Check your internet connection and try again — nothing was lost.' } };
  }
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...children: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) (e as any)[k] = v;
    else if (k === 'dataset') Object.assign(e.dataset, v); else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

export const sessionEndedHtml = (action: string) =>
  `Your session has ended. <a href="/studio/login?next=${encodeURIComponent(location.pathname)}" target="_blank" rel="noopener">Sign in again in a new tab ↗</a>, then press ${esc(action)} again — your changes are still here.`;

export function liveText(live: any): { kind: 'ok' | 'warn'; extra: string } {
  if (!live || !live.failed?.length) return { kind: 'ok', extra: live?.mode === 'vercel' ? ' The site is updated.' : '' };
  return { kind: 'warn', extra: ` But ${live.failed.length} cached page(s) could not be refreshed yet, so some visitors may briefly see the old version — it refreshes itself within 10 minutes.` };
}

/** Shrink large photos in the browser so uploads stay under the 4 MB limit (and HEIC from iPhones becomes JPEG). */
export async function prepareUpload(file: File): Promise<File> {
  const LIMIT = 4_000_000;
  const heic = /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (file.size <= LIMIT && !heic) return file;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any); }
  catch { throw new Error(heic ? 'This browser can’t read HEIC photos. Export the photo as JPEG first (or upload from Safari).' : 'This file isn’t an image the browser can read.'); }
  const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.92, 0.86, 0.8, 0.72]) {
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= LIMIT) return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  }
  throw new Error('This photo is too large even after shrinking. Try a smaller version.');
}
