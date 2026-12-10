import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { publishStory, publishedSlugs } from '../../../../../lib/server/studio-stories';
import { affectedPaths, refreshPublicPages } from '../../../../../lib/server/revalidate';
export const prerender = false;

/** Publish the saved draft at { version }. Then refresh every cached page that shows stories. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The publish request was incomplete. Please try again.' }, 400);
  try {
    const r = await publishStory(ctx.params.id ?? '', input.version, owner.email);
    if (!r.ok) return json(r, r.status);
    const live = await refreshPublicPages(ctx.url.origin, affectedPaths(r.story.slug, await publishedSlugs()));
    return json({ ok: true, doc: r.doc, url: `/blog/${r.story.slug}`, live });
  } catch (err) {
    console.error('studio publish error:', (err as Error).message);
    return json({ error: 'Publishing failed because the database could not be reached. Nothing changed on the site — try again.' }, 503);
  }
};
