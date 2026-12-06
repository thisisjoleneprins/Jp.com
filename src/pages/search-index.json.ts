import type { APIRoute } from 'astro';
import { getStories, getCollectionLabel, storyPlainText } from '../lib/content';

/** Static keyword index over published stories (titles + body text). Rebuilt on every build. */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify(
      getStories().map((s) => ({
        id: s.id, slug: s.slug, collection: s.collection, collectionLabel: getCollectionLabel(s.collection),
        title: s.title, subtitle: s.subtitle ?? '', excerpt: s.excerpt, text: storyPlainText(s),
      })),
    ),
    { headers: { 'Content-Type': 'application/json' } },
  );
