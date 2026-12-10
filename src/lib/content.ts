/**
 * Content access layer (milestone 3B): every public template reads content through these async functions.
 * They read the PUBLISHED revision of each document from the database, once per request (request memo), and
 * validate it with the shared schemas. src/content holds the seed input only. In a Studio preview the overlay
 * substitutes drafts for the documents being previewed. No fallback: a database error fails the request.
 */
import { z } from 'astro/zod';
import * as S from './schema';
import { db } from './server/db';
import { memo, getPreview } from './server/request-store';

type Kind = 'settings' | 'author' | 'page' | 'gallery_pair' | 'media_entry' | 'asset' | 'story';
interface Doc { kind: Kind; id: string; data: unknown; order: number | null }

function parse<T extends z.ZodType>(schema: T, data: unknown, label: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new Error(`Invalid published content in ${label}:\n${z.prettifyError(r.error)}`);
  return r.data;
}

/** Published documents of the given kinds, with any preview overlay applied. */
export async function loadDocs(kinds: Kind[]): Promise<Doc[]> {
  const preview = getPreview();
  const draftKinds = kinds.filter((k) => preview?.kinds.has(k) || (k === 'asset' && preview?.draftAssets));
  const rows = await (await db()).query<{ kind: Kind; id: string; data: unknown; sort_order: number | null }>(
    `SELECT kind, id, CASE WHEN kind = ANY($2::text[]) THEN draft ELSE published END AS data, sort_order
     FROM content_documents WHERE kind = ANY($1::text[]) AND (published IS NOT NULL OR kind = ANY($2::text[]))`,
    [kinds, draftKinds],
  );
  const docs = rows.map((r) => ({ kind: r.kind, id: r.id, data: r.data, order: r.sort_order }));
  if (preview?.docs.size) {
    for (const [key, data] of preview.docs) {
      const [kind, id] = key.split(':') as [Kind, string];
      if (!kinds.includes(kind)) continue;
      const i = docs.findIndex((d) => d.kind === kind && d.id === id);
      if (i >= 0) docs[i] = { ...docs[i], data }; else docs.push({ kind, id, data, order: null });
    }
  }
  return docs;
}

const site = () => memo('site', async () => {
  const docs = await loadDocs(['settings', 'author', 'page']);
  const one = (kind: Kind, id?: string) => docs.find((d) => d.kind === kind && (!id || d.id === id))?.data;
  const need = (kind: Kind, id?: string) => { const v = one(kind, id); if (v === undefined) throw new Error(`No published ${kind}${id ? ` “${id}”` : ''} in the database.`); return v; };
  return {
    settings: parse(S.settings, need('settings'), 'settings'),
    author: parse(S.author, need('author'), 'author'),
    pages: {
      home: parse(S.homePage, need('page', 'home'), 'page home'),
      'my-story': parse(S.myStoryPage, need('page', 'my-story'), 'page my-story'),
      blog: parse(S.blogPage, need('page', 'blog'), 'page blog'),
      contact: parse(S.contactPage, need('page', 'contact'), 'page contact'),
      coaching: parse(S.coachingPage, need('page', 'coaching'), 'page coaching'),
    },
  };
});

// In an owner preview, images may be new drafts that still lack alt text; publishing always requires it.
const previewAsset = S.asset.extend({ alt: z.string() });
const assets = () => memo('assets', async () => {
  const schema = getPreview()?.draftAssets ? previewAsset : S.asset;
  return new Map((await loadDocs(['asset'])).map((d) => { const a = parse(schema, d.data, `asset ${d.id}`); return [a.id, a as S.Asset] as const; }));
});

export type Pages = Awaited<ReturnType<typeof site>>['pages'];
export type PageId = keyof Pages;

export const getSettings = async () => (await site()).settings;
export const getAuthor = async () => (await site()).author;
export const getPage = async <P extends PageId>(id: P): Promise<Pages[P]> => (await site()).pages[id];

export async function getAsset(id: string): Promise<S.Asset> {
  const a = (await assets()).get(id);
  if (!a) throw new Error(`Unknown or unpublished asset: ${id}`);
  return a;
}
export const hasAsset = async (id: string) => (await assets()).has(id);

export async function getCollectionLabel(key: S.CollectionKey): Promise<string> {
  return (await getSettings()).collections.find((c) => c.key === key)?.label ?? key;
}

export const getGallery = () => memo('gallery', async () =>
  (await loadDocs(['gallery_pair'])).map((d) => parse(S.galleryPair, d.data, `gallery pair ${d.id}`))
    .filter((g) => g.status === 'published').sort((a, b) => a.order - b.order));

export const getMedia = () => memo('media', async () =>
  (await loadDocs(['media_entry'])).map((d) => ({ entry: parse(S.mediaEntry, d.data, `media entry ${d.id}`), order: d.order ?? 0 }))
    .filter(({ entry }) => entry.status === 'published')
    .sort((a, b) => (b.entry.date ?? '').localeCompare(a.entry.date ?? '') || a.order - b.order).map(({ entry }) => entry));
