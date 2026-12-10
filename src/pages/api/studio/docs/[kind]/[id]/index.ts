import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../../lib/server/auth';
import { getDoc, saveDoc, publishIssues, type DocKind } from '../../../../../../lib/server/studio-docs';
export const prerender = false;
const KINDS = new Set(['page', 'settings', 'author']);

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  if (!KINDS.has(ctx.params.kind!)) return json({ error: 'Unknown content type.' }, 404);
  const doc = await getDoc(ctx.params.kind as DocKind, ctx.params.id ?? '');
  return doc ? json({ doc, issues: publishIssues(doc.kind, doc.id, doc.draft) }) : json({ error: 'This content no longer exists.' }, 404);
};

/** Save draft: { version, data } */
export const PUT: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  if (!KINDS.has(ctx.params.kind!)) return json({ error: 'Unknown content type.' }, 404);
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The save request was incomplete. Please try again.' }, 400);
  try {
    const r = await saveDoc(ctx.params.kind as DocKind, ctx.params.id ?? '', input.version, input.data, owner.email);
    return r.ok ? json(r) : json(r, r.status);
  } catch (err) {
    console.error('studio save error:', (err as Error).message);
    return json({ error: 'Saving failed because the database could not be reached. Your changes are still in the editor — try again.' }, 503);
  }
};
