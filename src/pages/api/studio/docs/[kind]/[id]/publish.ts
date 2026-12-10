import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../../lib/server/auth';
import { publishDocs, getDoc, type DocKind } from '../../../../../../lib/server/studio-docs';
import { pathsFor, refreshPublicPages } from '../../../../../../lib/server/revalidate';
export const prerender = false;

/** Publish the saved draft at { version }, then refresh the cached pages that show it. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const kind = ctx.params.kind as DocKind;
  if (!['page', 'settings', 'author'].includes(kind)) return json({ error: 'Unknown content type.' }, 404);
  const input = await ctx.request.json().catch(() => null);
  if (!input || !Number.isInteger(input.version)) return json({ error: 'The publish request was incomplete. Please try again.' }, 400);
  try {
    const r = await publishDocs([{ kind, id: ctx.params.id ?? '', version: input.version }], owner.email);
    if (!r.ok) return json(r, r.status);
    const live = await refreshPublicPages(ctx.url.origin, pathsFor(r.published));
    return json({ ok: true, doc: await getDoc(kind, ctx.params.id ?? ''), live });
  } catch (err) {
    console.error('studio publish error:', (err as Error).message);
    return json({ error: 'Publishing failed because the database could not be reached. Nothing changed on the site — try again.' }, 503);
  }
};
