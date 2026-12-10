import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { listDocs, saveCollection, publishIssues } from '../../../../../lib/server/studio-docs';
export const prerender = false;
const KINDS = new Set(['gallery_pair', 'media_entry']);

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const kind = ctx.params.kind as 'gallery_pair' | 'media_entry';
  if (!KINDS.has(kind)) return json({ error: 'Unknown content type.' }, 404);
  const docs = await listDocs(kind);
  return json({ docs, issues: Object.fromEntries(docs.map((d) => [d.id, publishIssues(kind, d.id, d.draft)])) });
};

/** Save every item (order = list order): { items: [{ id?, version?, data }] } */
export const PUT: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const kind = ctx.params.kind as 'gallery_pair' | 'media_entry';
  if (!KINDS.has(kind)) return json({ error: 'Unknown content type.' }, 404);
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Array.isArray(input.items)) return json({ error: 'The save request was incomplete. Please try again.' }, 400);
  try {
    const r = await saveCollection(kind, input.items, owner.email);
    return r.ok ? json(r) : json(r, r.status);
  } catch (err) {
    console.error('studio collection save error:', (err as Error).message);
    return json({ error: 'Saving failed because the database could not be reached. Your changes are still in the editor — try again.' }, 503);
  }
};
