import type { APIRoute } from 'astro';
import { db } from '../../../lib/server/db';
import { mediaStore, contentTypeOf } from '../../../lib/server/media-store';
import { currentOwner } from '../../../lib/server/auth';
import { assetTag } from '../../../lib/server/cdn-cache';
export const prerender = false;

/**
 * Uploaded image files. Published images are public and cached for a year (names are content-hashed);
 * images that have never been published are only served to the signed-in owner, never cached.
 */
export const GET: APIRoute = async (ctx) => {
  const { asset = '', file = '' } = ctx.params;
  if (!/^[a-z0-9-]+$/.test(asset) || !/^[a-z0-9.-]+\.(avif|webp|jpg|png)$/.test(file) || !file.startsWith(`${asset}-`)) return notFound();
  const rows = await (await db()).query<{ live: boolean }>(`SELECT published IS NOT NULL AS live FROM content_documents WHERE kind = 'asset' AND id = $1`, [asset]);
  if (!rows.length) return notFound();
  const live = rows[0].live;
  if (!live && !(await currentOwner(ctx))) return notFound();
  const body = await mediaStore().get(`${asset}/${file}`);
  if (!body) return notFound();
  return new Response(new Uint8Array(body), { headers: {
    'Content-Type': contentTypeOf(file),
    'Cache-Control': live ? 'public, max-age=31536000, immutable' : 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    // Tagged so deleting the image clears Vercel's CDN copy (lib/server/cdn-cache.ts).
    ...(live ? { 'Vercel-Cache-Tag': assetTag(asset) } : { 'X-Robots-Tag': 'noindex' }),
  } });
};

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
