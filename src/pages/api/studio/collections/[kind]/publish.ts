import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { listDocs, publishDocs } from '../../../../../lib/server/studio-docs';
import { pathsFor, refreshPublicPages } from '../../../../../lib/server/revalidate';
export const prerender = false;

/** Publish the whole collection as saved: { items: [{ id, version }] } — shown items go live, hidden ones go offline. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const kind = ctx.params.kind as 'gallery_pair' | 'media_entry';
  if (kind !== 'gallery_pair' && kind !== 'media_entry') return json({ error: 'Unknown content type.' }, 404);
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Array.isArray(input.items)) return json({ error: 'The publish request was incomplete. Please try again.' }, 400);
  try {
    const r = await publishDocs(input.items.map((i: any) => ({ kind, id: String(i.id), version: Number(i.version) })), owner.email);
    if (!r.ok) return json(r, r.status);
    const live = await refreshPublicPages(ctx.url.origin, pathsFor(r.published));
    return json({ ok: true, docs: await listDocs(kind), live });
  } catch (err) {
    console.error('studio collection publish error:', (err as Error).message);
    return json({ error: 'Publishing failed because the database could not be reached. Nothing changed on the site — try again.' }, 503);
  }
};
