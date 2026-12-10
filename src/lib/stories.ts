/**
 * Published stories, read from the database at request time (publication contract, milestones 3A/3B).
 * Public story pages are rendered on demand and cached by Vercel ISR; a Studio publish refreshes them.
 * Drafts never leave the database through these functions (except in an owner-only Studio preview overlay).
 */
import { z } from 'astro/zod';
import * as S from './schema';
import { loadDocs, hasAsset } from './content';
import { memo } from './server/request-store';

async function parseStory(data: unknown, id: string): Promise<S.Story> {
  const r = S.story.safeParse(data);
  if (!r.success) throw new Error(`Published story “${id}” is invalid:\n${z.prettifyError(r.error)}`);
  for (const ref of storyAssetRefs(r.data)) if (!(await hasAsset(ref))) throw new Error(`Story “${id}” uses an unknown or unpublished image: ${ref}`);
  return r.data;
}

export function storyAssetRefs(s: Pick<S.Story, 'mainImage' | 'cardImage' | 'portraitImage' | 'body'>): string[] {
  return [s.mainImage, s.cardImage, s.portraitImage, ...s.body.flatMap((b) => (b.type === 'figure' ? b.images : []))].filter(
    (x): x is string => !!x,
  );
}

const order = (a: S.Story, b: S.Story) =>
  (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.order - b.order || a.title.localeCompare(b.title);

const all = () => memo('stories', async () =>
  (await Promise.all((await loadDocs(['story'])).map((d) => parseStory(d.data, d.id)))).sort(order));

/** Published stories only: newest first once dates exist, otherwise the stable editorial `order`. */
export async function getPublishedStories(opts: { collection?: S.CollectionKey } = {}): Promise<S.Story[]> {
  return (await all()).filter((s) => (opts.collection ? s.collection === opts.collection : true));
}

export async function getPublishedStory(slug: string): Promise<S.Story | undefined> {
  if (!S.slug.safeParse(slug).success) return undefined;
  return (await all()).find((s) => s.slug === slug);
}

/** Plain text used by the keyword search (published stories only). */
export function storyPlainText(s: S.Story): string {
  return s.body
    .map((b) => (b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote' ? b.text : b.type === 'list' || b.type === 'notes' ? b.items.join(' ') : ''))
    .join('\n');
}
