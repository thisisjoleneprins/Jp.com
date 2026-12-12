import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { getImage, usage, saveImageMeta, deleteImage } from '../../../../../lib/server/studio-images';
import { purgeTags, assetTag } from '../../../../../lib/server/cdn-cache';
export const prerender = false;

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const doc = await getImage(ctx.params.id ?? '');
  return doc ? json({ doc, usage: await usage(doc.id) }) : json({ error: 'This image no longer exists.' }, 404);
};

/** Save alt text, credit and focus point: { version, alt, credit, focus: {x, y} } */
export const PUT: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The save request was incomplete.' }, 400);
  const r = await saveImageMeta(ctx.params.id ?? '', input.version, input, owner.email);
  return r.ok ? json(r) : json(r, r.status);
};

export const DELETE: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const r = await deleteImage(ctx.params.id ?? '');
  if (!r.ok) return json(r, r.status);
  // Its files may still sit in Vercel's CDN cache: delete them there too.
  const failed = await purgeTags([assetTag(ctx.params.id ?? '')]);
  return json({ ...r, cdn: failed.length ? 'not cleared' : 'cleared' });
};
