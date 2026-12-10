import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { unpublishStory, publishedSlugs } from '../../../../../lib/server/studio-stories';
import { affectedPaths, refreshPublicPages } from '../../../../../lib/server/revalidate';
export const prerender = false;

/** Take a story off the site (the draft is kept). Then refresh every cached page that showed it. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner;
  try {
    const r = await unpublishStory(ctx.params.id ?? '', owner.email);
    if (!r.ok) return json(r, r.status);
    const live = await refreshPublicPages(ctx.url.origin, affectedPaths(r.slug, await publishedSlugs()));
    return json({ ok: true, doc: r.doc, live });
  } catch (err) {
    console.error('studio unpublish error:', (err as Error).message);
    return json({ error: 'Unpublishing failed because the database could not be reached. The story is still live — try again.' }, 503);
  }
};
