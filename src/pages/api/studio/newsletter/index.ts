import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../lib/server/auth';
import { createCampaign } from '../../../../lib/server/newsletter/campaigns';
export const prerender = false;

/** New issue from a published story: { storyId } → { id }. Creates a private draft only; nothing is sent. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || typeof input.storyId !== 'string') return json({ error: 'Choose a published story.' }, 400);
  try {
    const r = await createCampaign(input.storyId, owner.email);
    return r.ok ? json(r, 201) : json(r, r.status);
  } catch (err) {
    console.error('newsletter create error:', (err as Error).message);
    return json({ error: 'The issue couldn’t be created because the database could not be reached. Try again.' }, 503);
  }
};
