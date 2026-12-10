import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { getStoryDoc, saveDraft } from '../../../../../lib/server/studio-stories';
export const prerender = false;

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner;
  const doc = await getStoryDoc(ctx.params.id ?? '');
  return doc ? json(doc) : json({ error: 'This story no longer exists.' }, 404);
};

/** Save draft: { version, story: { title, subtitle, excerpt, collection, mainImage, cardImage, portraitImage, body } } */
export const PUT: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The save request was incomplete. Please try again.' }, 400);
  try {
    const r = await saveDraft(ctx.params.id ?? '', input.version, input.story, owner.email);
    return r.ok ? json({ ok: true, doc: r.doc }) : json(r, r.status);
  } catch (err) {
    console.error('studio save error:', (err as Error).message);
    return json({ error: 'Saving failed because the database could not be reached. Your text is still in the editor — try again.' }, 503);
  }
};
