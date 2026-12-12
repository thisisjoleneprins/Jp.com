/**
 * Studio story store (milestone 3A). A story document has a working `draft` and a separate `published`
 * revision. Every write is one SQL statement (atomic on Neon's HTTP driver and on PGlite) and names the
 * draft version it was based on, so a stale tab can never overwrite newer work.
 */
import { z } from 'astro/zod';
import * as S from '../schema';
import { db } from './db';
import { storyAssetRefs } from '../stories';
import { existingImages, draftImageProblems } from './studio-assets';

export interface StoryDoc {
  id: string;
  draft: Record<string, any>;
  version: number;
  publishedVersion: number | null;
  isPublished: boolean;
  draftUpdatedAt: string;
  publishedAt: string | null;
}

export type Fail = { ok: false; status: number; error: string; fields?: Record<string, string[]>; currentVersion?: number };

/** Fields the editor may change. Identity (id, slug), order, author, source and status are server-controlled. */
const draftBlock = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: z.string() }),
  z.object({ type: z.literal('heading'), text: z.string() }),
  z.object({ type: z.literal('list'), items: z.array(z.string()) }),
  z.object({ type: z.literal('quote'), text: z.string() }),
  z.object({ type: z.literal('notes'), items: z.array(z.string()) }),
  z.object({ type: z.literal('figure'), layout: z.enum(['single', 'pair']), images: z.array(S.assetId).min(1).max(2) }),
]);
const editable = z.object({
  title: z.string().trim().min(1, 'Give the story a title.').max(200),
  subtitle: z.string().trim().max(300).optional(),
  excerpt: z.string().trim().max(600),
  collection: S.collectionKey,
  mainImage: z.string(),
  cardImage: z.string().optional(),
  portraitImage: z.string().optional(),
  body: z.array(draftBlock).max(400),
});

const toDoc = (r: any): StoryDoc => ({
  id: r.id, draft: r.draft, version: r.draft_version, publishedVersion: r.published_version ?? null,
  isPublished: r.published !== null && r.published !== undefined, draftUpdatedAt: String(r.draft_updated_at),
  publishedAt: r.published_at ? String(r.published_at) : null,
});

export async function listStories() {
  const rows = await (await db()).query(
    `SELECT id, draft->>'title' AS title, draft->>'collection' AS collection, (draft->>'order')::int AS ord,
            published IS NOT NULL AS is_published, draft_version, published_version, draft_updated_at
     FROM content_documents WHERE kind = 'story' ORDER BY draft_updated_at DESC, (draft->>'order')::int`,
  );
  return rows.map((r: any) => ({
    id: r.id as string, title: (r.title as string) || 'Untitled', collection: r.collection as S.CollectionKey,
    status: !r.is_published ? 'draft' : r.draft_version !== r.published_version ? 'changed' : 'published',
    updatedAt: String(r.draft_updated_at),
  }));
}

export async function getStoryDoc(id: string): Promise<StoryDoc | undefined> {
  if (!S.slug.safeParse(id).success) return undefined;
  const rows = await (await db()).query(
    `SELECT id, draft, published, draft_version, published_version, draft_updated_at, published_at
     FROM content_documents WHERE kind = 'story' AND id = $1`, [id]);
  return rows[0] ? toDoc(rows[0]) : undefined;
}

const slugify = (title: string) =>
  title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'story';

export async function createStory(input: { title: string; collection: string }, actor: string): Promise<{ ok: true; id: string } | Fail> {
  const parsed = z.object({ title: editable.shape.title, collection: S.collectionKey }).safeParse(input);
  if (!parsed.success) return { ok: false, status: 422, error: 'Please check the highlighted fields.', fields: z.flattenError(parsed.error).fieldErrors as any };
  const q = await db();
  const base = slugify(parsed.data.title);
  const taken = new Set((await q.query<{ id: string }>(`SELECT id FROM content_documents WHERE kind = 'story' AND (id = $1 OR id LIKE $1 || '-%')`, [base])).map((r) => r.id));
  let id = base; for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  const [{ next }] = await q.query<{ next: number }>(`SELECT coalesce(max((draft->>'order')::int), 0) + 1 AS next FROM content_documents WHERE kind = 'story'`);
  const draft = {
    id, slug: id, status: 'draft', order: next, collection: parsed.data.collection, title: parsed.data.title,
    excerpt: '', author: await authorId(), mainImage: '', body: [{ type: 'paragraph', text: '' }],
    source: { path: 'studio', language: 'en' },
  };
  const rows = await q.query(
    `WITH ins AS (
       INSERT INTO content_documents (kind, id, draft, sort_order, updated_by) VALUES ('story', $1, $2::jsonb, $3, 'studio')
       ON CONFLICT DO NOTHING RETURNING id, draft)
     INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'story', id, 'save_draft', draft, $4 FROM ins RETURNING id`,
    [id, JSON.stringify(draft), next, actor]);
  return rows.length ? { ok: true, id } : { ok: false, status: 409, error: 'A story with this address was just created. Try again.' };
}

/** Save the working draft. Fails with 409 when `version` is not the latest saved version. */
export async function saveDraft(id: string, version: number, input: unknown, actor: string): Promise<{ ok: true; doc: StoryDoc } | Fail> {
  const doc = await getStoryDoc(id);
  if (!doc) return { ok: false, status: 404, error: 'This story no longer exists.' };
  const parsed = editable.safeParse(input);
  if (!parsed.success) return { ok: false, status: 422, error: 'Please check the highlighted fields.', fields: fieldErrors(parsed.error) };
  const e = parsed.data;
  const next: Record<string, any> = { ...doc.draft, title: e.title, excerpt: e.excerpt, collection: e.collection, mainImage: e.mainImage, body: e.body };
  for (const k of ['subtitle', 'cardImage', 'portraitImage'] as const) { if (e[k]) next[k] = e[k]; else delete next[k]; }
  const refs = [e.mainImage, e.cardImage, e.portraitImage, ...e.body.flatMap((b) => (b.type === 'figure' ? b.images : []))].filter((x): x is string => !!x);
  const known = await existingImages(refs);
  const unknownImages = refs.filter((x) => !known.has(x));
  if (unknownImages.length) return { ok: false, status: 422, error: 'Choose images from the library.', fields: { mainImage: [`Unknown image: ${unknownImages.join(', ')}`] } };
  const rows = await (await db()).query(
    `WITH upd AS (
       UPDATE content_documents SET draft = $3::jsonb, draft_version = draft_version + 1, draft_updated_at = now(), updated_by = 'studio'
       WHERE kind = 'story' AND id = $1 AND draft_version = $2
       RETURNING id, draft, published, draft_version, published_version, draft_updated_at, published_at),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'story', id, 'save_draft', draft, $4 FROM upd)
     SELECT * FROM upd`,
    [id, version, JSON.stringify(next), actor]);
  if (!rows.length) return conflict(id);
  return { ok: true, doc: toDoc(rows[0]) };
}

/** Publish the saved draft at `version`: validated in full, then copied to the public revision in one statement. */
export async function publishStory(id: string, version: number, actor: string): Promise<{ ok: true; doc: StoryDoc; story: S.Story } | Fail> {
  const doc = await getStoryDoc(id);
  if (!doc) return { ok: false, status: 404, error: 'This story no longer exists.' };
  if (doc.version !== version) return conflict(id);
  const candidate: Record<string, any> = { ...doc.draft, status: 'published' };
  // New Studio stories get a publication date the first time they go live; imported, undated stories keep their order.
  if (!candidate.publishedAt && candidate.source?.path === 'studio') candidate.publishedAt = new Date().toISOString().slice(0, 10);
  if (Array.isArray(candidate.body)) candidate.body = candidate.body.filter((b: any) => !isEmptyBlock(b));
  const r = S.story.safeParse(candidate);
  if (!r.success) return { ok: false, status: 422, error: 'This story isn’t ready to publish yet.', fields: publishErrors(r.error) };
  const refsP = storyAssetRefs(r.data);
  const knownP = await existingImages(refsP);
  const missing = refsP.filter((ref) => !knownP.has(ref));
  if (missing.length) return { ok: false, status: 422, error: 'Some images are not in the library.', fields: { mainImage: missing.map((m) => `Unknown image: ${m}`) } };
  const imgProblems = await draftImageProblems(refsP);
  if (imgProblems.length) return { ok: false, status: 422, error: imgProblems.join(' '), fields: { mainImage: imgProblems } };
  const clash = await (await db()).query(`SELECT id FROM content_documents WHERE kind = 'story' AND id <> $1 AND published->>'slug' = $2`, [id, r.data.slug]);
  if (clash.length) return { ok: false, status: 409, error: `Another published story already uses /blog/${r.data.slug}.` };
  const published = { ...r.data };
  const draft = { ...doc.draft, publishedAt: published.publishedAt, body: published.body };
  if (!published.publishedAt) delete (draft as any).publishedAt;
  const rows = await (await db()).query(
    `WITH upd AS (
       UPDATE content_documents SET draft = $3::jsonb, published = $4::jsonb, draft_version = draft_version + 1,
         published_version = draft_version + 1, draft_updated_at = now(), published_at = now(), updated_by = 'studio'
       WHERE kind = 'story' AND id = $1 AND draft_version = $2
       RETURNING id, draft, published, draft_version, published_version, draft_updated_at, published_at),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'story', id, 'publish', published, $5 FROM upd),
     -- New uploads used by the story go live with it (they were private drafts until now).
     imgs AS (UPDATE content_documents a SET published = a.draft, published_version = a.draft_version, published_at = now()
              WHERE a.kind = 'asset' AND a.id = ANY($6::text[]) AND a.published IS NULL AND EXISTS (SELECT 1 FROM upd) RETURNING a.id),
     imgrev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'asset', a.id, 'publish', a.draft, $5 FROM content_documents a JOIN imgs ON a.kind = 'asset' AND a.id = imgs.id)
     SELECT * FROM upd`,
    [id, version, JSON.stringify(draft), JSON.stringify(published), actor, refsP]);
  if (!rows.length) return conflict(id);
  return { ok: true, doc: toDoc(rows[0]), story: r.data };
}

export async function unpublishStory(id: string, actor: string): Promise<{ ok: true; doc: StoryDoc; slug: string } | (Fail & { issue?: string })> {
  // A newsletter issue that is scheduled, sending or unresolved holds the story (newsletter_holds, Phase 5B). The hold is
  // checked on the same row this statement updates, so an approval racing this unpublish can't both succeed.
  const rows = await (await db()).query(
    `WITH upd AS (
       UPDATE content_documents SET published = NULL, published_version = NULL, published_at = NULL, updated_by = 'studio'
       WHERE kind = 'story' AND id = $1 AND published IS NOT NULL AND cardinality(newsletter_holds) = 0
       RETURNING id, draft, published, draft_version, published_version, draft_updated_at, published_at),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'story', id, 'unpublish', NULL, $2 FROM upd)
     SELECT * FROM upd`, [id, actor]);
  if (!rows.length) {
    const doc = await getStoryDoc(id);
    if (!doc) return { ok: false, status: 404, error: 'This story no longer exists.' };
    const [h] = await (await db()).query<{ holds: string[] }>(`SELECT newsletter_holds AS holds FROM content_documents WHERE kind = 'story' AND id = $1`, [id]);
    if (doc.isPublished && h?.holds?.length) return { ok: false, status: 409, issue: `/studio/newsletter/${h.holds[0]}`,
      error: 'A newsletter issue about this story is scheduled, being sent or waiting for review, so the story can’t be unpublished yet: the email links to it. Cancel or finish the issue first.' };
    return { ok: false, status: 409, error: 'This story is not published.' };
  }
  const doc = toDoc(rows[0]);
  return { ok: true, doc, slug: doc.draft.slug };
}

export async function publishedSlugs(): Promise<string[]> {
  return (await (await db()).query<{ slug: string }>(`SELECT published->>'slug' AS slug FROM content_documents WHERE kind = 'story' AND published IS NOT NULL`)).map((r) => r.slug);
}

async function conflict(id: string): Promise<Fail> {
  const doc = await getStoryDoc(id);
  if (!doc) return { ok: false, status: 404, error: 'This story no longer exists.' };
  return { ok: false, status: 409, currentVersion: doc.version,
    error: 'This story was changed somewhere else (another tab or device) after you opened it. Reload to get the latest version — your unsaved text is kept in the box below so you can copy it.' };
}

async function authorId(): Promise<string> {
  const [row] = await (await db()).query<{ id: string }>(`SELECT id FROM content_documents WHERE kind = 'author' ORDER BY id LIMIT 1`);
  return row?.id ?? 'jolene-prins';
}

function isEmptyBlock(b: any): boolean {
  if (b?.type === 'list' || b?.type === 'notes') return !b.items?.some((x: string) => x.trim());
  if (b?.type === 'paragraph' || b?.type === 'heading' || b?.type === 'quote') return !b.text?.trim();
  return false;
}

function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) (out[String(issue.path[0] ?? '_form')] ??= []).push(issue.message);
  return out;
}

const PUBLISH_MESSAGES: Record<string, string> = {
  excerpt: 'Write a short excerpt — it appears on story cards and in search.',
  mainImage: 'Choose a main image.',
  body: 'Add at least one paragraph to the story.',
  title: 'Give the story a title.',
};
function publishErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '_form');
    const msg = PUBLISH_MESSAGES[key] ?? `${key}: ${issue.message}`;
    if (!(out[key] ??= []).includes(msg)) out[key].push(msg);
  }
  return out;
}

export async function collections(): Promise<{ key: S.CollectionKey; label: string }[]> {
  const [row] = await (await db()).query<{ draft: any }>(`SELECT draft FROM content_documents WHERE kind = 'settings' LIMIT 1`);
  return S.settings.shape.collections.parse(row.draft.collections);
}
