import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { getStoryDoc, publishedSlugs } from '../../../../../lib/server/studio-stories';
import { affectedPaths, refreshPublicPages } from '../../../../../lib/server/revalidate';
export const prerender = false;

/** Retry the page refresh after a publish/unpublish whose refresh partly failed. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner;
  const doc = await getStoryDoc(ctx.params.id ?? '');
  if (!doc) return json({ error: 'This story no longer exists.' }, 404);
  return json({ ok: true, live: await refreshPublicPages(ctx.url.origin, affectedPaths(doc.draft.slug, await publishedSlugs())) });
};
