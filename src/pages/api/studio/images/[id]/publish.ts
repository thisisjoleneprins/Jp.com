import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { publishImage } from '../../../../../lib/server/studio-images';
import { pathsFor, refreshPublicPages } from '../../../../../lib/server/revalidate';
export const prerender = false;

/** Publish the image's saved alt text / credit / focus point / file: { version }. Refreshes every page. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The publish request was incomplete.' }, 400);
  const r = await publishImage(ctx.params.id ?? '', input.version, owner.email);
  if (!r.ok) return json(r, r.status);
  return json({ ok: true, doc: r.doc, live: await refreshPublicPages(ctx.url.origin, pathsFor([`asset:${r.doc.id}`])) });
};
