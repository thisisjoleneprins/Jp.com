/**
 * Published stories, read from the database at request time (milestone 3A publication contract).
 * Public pages that list or show stories are rendered on demand and cached by Vercel ISR; a Studio publish
 * refreshes them (src/lib/server/revalidate.ts). Drafts never leave the database through these functions.
 */
import { z } from 'astro/zod';
import * as S from './schema';
import { db } from './server/db';
import { getAsset } from './content';

function parseStory(data: unknown, id: string): S.Story {
  const r = S.story.safeParse(data);
  if (!r.success) throw new Error(`Published story “${id}” is invalid:\n${z.prettifyError(r.error)}`);
  for (const ref of storyAssetRefs(r.data)) getAsset(ref); // throws on an unknown asset id
  return r.data;
}

export function storyAssetRefs(s: S.Story): string[] {
  return [s.mainImage, s.cardImage, s.portraitImage, ...s.body.flatMap((b) => (b.type === 'figure' ? b.images : []))].filter(
    (x): x is string => !!x,
  );
}

const order = (a: S.Story, b: S.Story) =>
  (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.order - b.order || a.title.localeCompare(b.title);

/** Published stories only: newest first once dates exist, otherwise the stable editorial `order`. */
export async function getPublishedStories(opts: { collection?: S.CollectionKey } = {}): Promise<S.Story[]> {
  const rows = await (await db()).query<{ id: string; published: unknown }>(
    `SELECT id, published FROM content_documents WHERE kind = 'story' AND published IS NOT NULL`,
  );
  return rows
    .map((r) => parseStory(r.published, r.id))
    .filter((s) => (opts.collection ? s.collection === opts.collection : true))
    .sort(order);
}

export async function getPublishedStory(slug: string): Promise<S.Story | undefined> {
  if (!S.slug.safeParse(slug).success) return undefined;
  const rows = await (await db()).query<{ id: string; published: unknown }>(
    `SELECT id, published FROM content_documents WHERE kind = 'story' AND published IS NOT NULL AND published->>'slug' = $1`,
    [slug],
  );
  return rows[0] ? parseStory(rows[0].published, rows[0].id) : undefined;
}

/** Plain text used by the keyword search (published stories only). */
export function storyPlainText(s: S.Story): string {
  return s.body
    .map((b) => (b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote' ? b.text : b.type === 'list' || b.type === 'notes' ? b.items.join(' ') : ''))
    .join('\n');
}
