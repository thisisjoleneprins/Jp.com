import type { Asset } from './schema';

/**
 * Media URLs. Files live in public/media today; set PUBLIC_MEDIA_BASE_URL (e.g. a Vercel Blob or CDN origin)
 * to serve the same hashed files from elsewhere without touching templates.
 */
const BASE = (import.meta.env.PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/$/, '');
export const mediaUrl = (path: string) => (path.startsWith('/media/') ? BASE + path : path);

export function srcset(a: Asset, fmt: 'avif' | 'webp' | 'jpg' | 'mp4'): string {
  return (a.sources[fmt] ?? []).map(([w, u]) => `${mediaUrl(u)} ${w}w`).join(', ');
}

/** Pick the smallest variant at least `minWidth` wide (or the largest available). */
export function pick(a: Asset, fmt: 'avif' | 'webp' | 'jpg' | 'mp4', minWidth: number): string {
  const list = a.sources[fmt] ?? [];
  const hit = list.find(([w]) => w >= minWidth) ?? list[list.length - 1];
  return hit ? mediaUrl(hit[1]) : '';
}
