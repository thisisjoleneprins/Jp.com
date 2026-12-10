import type { APIRoute } from 'astro';
import { getSettings } from '../lib/content';
import { getPublishedStories, storyPlainText } from '../lib/stories';

/** Keyword index over published stories (titles + body text), read from the database on request.
 *  Cached by Vercel ISR and refreshed on every Studio publish/unpublish. */
export const prerender = false;

export const GET: APIRoute = async () => {
  const labels = Object.fromEntries((await getSettings()).collections.map((c) => [c.key, c.label]));
  return new Response(
    JSON.stringify(
      (await getPublishedStories()).map((s) => ({
        id: s.id, slug: s.slug, collection: s.collection, collectionLabel: labels[s.collection] ?? s.collection,
        title: s.title, subtitle: s.subtitle ?? '', excerpt: s.excerpt, text: storyPlainText(s),
      })),
    ),
    { headers: { 'Content-Type': 'application/json' } },
  );
};
