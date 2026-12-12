import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { composerState, saveCampaign, deleteCampaign } from '../../../../../lib/server/newsletter/campaigns';
export const prerender = false;

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const s = await composerState(ctx.params.id ?? '');
  return s ? json(s) : json({ error: 'This issue no longer exists.' }, 404);
};

/** Save the draft: { version, subject, previewText, intro, collection, includeImage }. 409 when stale or no longer a draft. */
export const PUT: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The save request was incomplete. Please try again.' }, 400);
  try {
    const r = await saveCampaign(ctx.params.id ?? '', input.version, input);
    return r.ok ? json(r) : json(r, r.status);
  } catch (err) {
    console.error('newsletter save error:', (err as Error).message);
    return json({ error: 'Saving failed because the database could not be reached. Your text is still in the editor — try again.' }, 503);
  }
};

export const DELETE: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The request was incomplete.' }, 400);
  const r = await deleteCampaign(ctx.params.id ?? '', input.version);
  return r.ok ? json(r) : json(r, r.status);
};
