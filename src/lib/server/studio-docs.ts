/**
 * Studio document store for pages, settings, author, gallery pairs and media entries (milestone 3B).
 * Save = spec-guided merge into the draft (stale-save safe). Publish = full schema validation, then one atomic
 * statement that copies drafts to published revisions — together with any draft-only images they use.
 */
import { z } from 'astro/zod';
import * as S from '../schema';
import { db } from './db';
import { mergeFields, MergeError, assetRefs } from './merge';
import { cleanBlocks } from './blocks';
import { PAGE_SPECS, SITE_SPECS, GALLERY_ITEM, MEDIA_ITEM, type Field } from '../studio/specs';

export type DocKind = 'page' | 'settings' | 'author' | 'gallery_pair' | 'media_entry';
export interface Doc { kind: DocKind; id: string; draft: any; version: number; publishedVersion: number | null; isPublished: boolean; order: number | null; updatedAt: string }
export type Fail = { ok: false; status: number; error: string; fields?: Record<string, string[]>; currentVersion?: number; conflicts?: string[] };

const SCHEMAS: Record<string, z.ZodType> = {
  'page:home': S.homePage, 'page:my-story': S.myStoryPage, 'page:blog': S.blogPage, 'page:contact': S.contactPage, 'page:coaching': S.coachingPage,
  settings: S.settings, author: S.author, gallery_pair: S.galleryPair, media_entry: S.mediaEntry,
};
export const schemaFor = (kind: DocKind, id: string) => SCHEMAS[kind === 'page' ? `page:${id}` : kind];

export function fieldsFor(kind: DocKind, id: string): Field[] | undefined {
  if (kind === 'page') return PAGE_SPECS[id]?.fields;
  if (kind === 'settings' || kind === 'author') return SITE_SPECS[kind].fields;
  if (kind === 'gallery_pair') return GALLERY_ITEM;
  if (kind === 'media_entry') return MEDIA_ITEM;
}

const toDoc = (r: any): Doc => ({ kind: r.kind, id: r.id, draft: r.draft, version: r.draft_version, publishedVersion: r.published_version ?? null,
  isPublished: r.published !== null && r.published !== undefined, order: r.sort_order ?? null, updatedAt: String(r.draft_updated_at) });
const COLS = 'kind, id, draft, published, draft_version, published_version, sort_order, draft_updated_at';

export async function getDoc(kind: DocKind, id: string): Promise<Doc | undefined> {
  if (!/^[a-z0-9-]+$/.test(id)) return undefined;
  const rows = await (await db()).query(`SELECT ${COLS} FROM content_documents WHERE kind = $1 AND id = $2`, [kind, id]);
  return rows[0] ? toDoc(rows[0]) : undefined;
}
export async function listDocs(kind: DocKind): Promise<Doc[]> {
  return (await (await db()).query(`SELECT ${COLS} FROM content_documents WHERE kind = $1 ORDER BY sort_order NULLS LAST, id`, [kind])).map(toDoc);
}

function prepare(kind: DocKind, id: string, existing: any, incoming: unknown): any {
  const fields = fieldsFor(kind, id);
  if (!fields) throw new MergeError('_form', 'This content can’t be edited here.');
  const merged = mergeFields(existing, incoming, fields);
  if (kind === 'page' && id === 'coaching' && Array.isArray(merged.tiles)) merged.tiles = merged.tiles.map((t: any) => ({ ...t, more: Array.isArray(t.more) ? t.more : [] }));
  return merged;
}

async function unknownImages(data: unknown): Promise<string[]> {
  const refs = assetRefs(data);
  if (!refs.length) return [];
  const rows = await (await db()).query<{ id: string }>(`SELECT id FROM content_documents WHERE kind = 'asset' AND id = ANY($1::text[])`, [refs]);
  const known = new Set(rows.map((r) => r.id));
  return refs.filter((r) => !known.has(r));
}

/** Issues that would block publishing (shown as warnings after a save). */
export function publishIssues(kind: DocKind, id: string, data: unknown): Record<string, string[]> {
  const r = schemaFor(kind, id).safeParse(finalize(kind, data));
  const out: Record<string, string[]> = {};
  if (!r.success) for (const i of r.error.issues) (out[i.path.join('.') || '_form'] ??= []).push(friendly(i));
  return out;
}
const friendly = (i: z.core.$ZodIssue) =>
  i.code === 'too_small' ? 'This can’t be empty.' : i.code === 'invalid_format' ? 'This doesn’t look right (check the address or email).' : i.message;

/** Normalisation applied when publishing: drop empty blocks/paragraphs. */
function finalize(kind: DocKind, data: any): any {
  const d = structuredClone(data);
  const strip = (arr: any) => (Array.isArray(arr) ? arr.filter((x: any) => typeof x !== 'string' || x.trim()) : arr);
  if (kind === 'page' && d?.id === 'coaching') d.tiles = d.tiles?.map((t: any) => ({ ...t, intro: strip(t.intro), more: cleanBlocks(t.more ?? []) }));
  for (const k of ['paragraphs', 'intro', 'bio']) if (Array.isArray(d?.[k])) d[k] = strip(d[k]);
  if (d?.hero?.readMore?.paragraphs) d.hero.readMore.paragraphs = strip(d.hero.readMore.paragraphs);
  return d;
}

function failFrom(err: unknown): Fail {
  if (err instanceof MergeError) return { ok: false, status: 422, error: 'Please check the highlighted fields.', fields: { [err.path]: [err.message] } };
  throw err;
}

export async function saveDoc(kind: DocKind, id: string, version: number, incoming: unknown, actor: string): Promise<{ ok: true; doc: Doc; issues: Record<string, string[]> } | Fail> {
  const doc = await getDoc(kind, id);
  if (!doc) return { ok: false, status: 404, error: 'This content no longer exists.' };
  let next: any;
  try { next = prepare(kind, id, doc.draft, incoming); } catch (e) { return failFrom(e); }
  const missing = await unknownImages(next);
  if (missing.length) return { ok: false, status: 422, error: 'Choose images from the library.', fields: { _form: [`Unknown image: ${missing.join(', ')}`] } };
  const rows = await (await db()).query(
    `WITH upd AS (
       UPDATE content_documents SET draft = $4::jsonb, draft_version = draft_version + 1, draft_updated_at = now(), updated_by = 'studio'
       WHERE kind = $1 AND id = $2 AND draft_version = $3 RETURNING ${COLS}),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT kind, id, 'save_draft', draft, $5 FROM upd)
     SELECT * FROM upd`, [kind, id, version, JSON.stringify(next), actor]);
  if (!rows.length) return conflict(kind, id);
  return { ok: true, doc: toDoc(rows[0]), issues: publishIssues(kind, id, next) };
}

async function conflict(kind: DocKind, id: string): Promise<Fail> {
  const doc = await getDoc(kind, id);
  if (!doc) return { ok: false, status: 404, error: 'This content no longer exists.' };
  return { ok: false, status: 409, currentVersion: doc.version, error: 'This was changed somewhere else (another tab or device) after you opened it. Reload to get the latest version — your unsaved text is kept below so you can copy it.' };
}

/** Collections (gallery, media entries): save every item in one statement; all versions must still match. */
export async function saveCollection(kind: 'gallery_pair' | 'media_entry', items: { id?: string; version?: number; data: unknown }[], actor: string)
  : Promise<{ ok: true; docs: Doc[]; issues: Record<string, Record<string, string[]>> } | Fail> {
  if (!Array.isArray(items) || items.length > 200) return { ok: false, status: 400, error: 'The save request was incomplete.' };
  const current = new Map((await listDocs(kind)).map((d) => [d.id, d]));
  const rows: { id: string; version: number | null; draft: any; order: number }[] = [];
  const ids = new Set<string>();
  for (const [i, item] of items.entries()) {
    const before = item.id ? current.get(item.id) : undefined;
    if (item.id && !before) return { ok: false, status: 409, error: 'An item was removed somewhere else. Reload to continue.', conflicts: [item.id] };
    let data: any;
    try { data = prepare(kind, item.id ?? 'new', before?.draft ?? {}, item.data); } catch (e) { const f = failFrom(e); f.fields = Object.fromEntries(Object.entries(f.fields ?? {}).map(([k, v]) => [`${item.id ?? `new-${i}`}:${k}`, v])); return f; }
    let id = before?.id ?? slug(kind === 'gallery_pair' ? data.subject : `${data.outlet ?? ''} ${data.title ?? ''}`);
    while (ids.has(id) || (!before && current.has(id))) id = `${id}-2`;
    ids.add(id);
    data = { ...data, id, status: (item.data as any)?.status === 'published' ? 'published' : 'draft' };
    if (kind === 'gallery_pair') data.order = i + 1;
    rows.push({ id, version: before ? item.version ?? -1 : null, draft: data, order: i });
  }
  const missing = await unknownImages(rows.map((r) => r.draft));
  if (missing.length) return { ok: false, status: 422, error: 'Choose images from the library.', fields: { _form: [`Unknown image: ${missing.join(', ')}`] } };
  const result = await (await db()).query(
    `WITH input AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS x(id text, version int, draft jsonb, "order" int)),
     stale AS (SELECT count(*)::int AS n FROM input i LEFT JOIN content_documents d ON d.kind = $1 AND d.id = i.id
               WHERE (i.version IS NULL AND d.id IS NOT NULL) OR (i.version IS NOT NULL AND (d.id IS NULL OR d.draft_version <> i.version))),
     changed AS (SELECT i.* FROM input i LEFT JOIN content_documents d ON d.kind = $1 AND d.id = i.id
                 WHERE d.id IS NULL OR d.draft IS DISTINCT FROM i.draft OR d.sort_order IS DISTINCT FROM i."order"),
     ins AS (INSERT INTO content_documents (kind, id, draft, sort_order, updated_by)
             SELECT $1, id, draft, "order", 'studio' FROM changed WHERE version IS NULL AND (SELECT n FROM stale) = 0 RETURNING kind, id, draft),
     upd AS (UPDATE content_documents d SET draft = c.draft, sort_order = c."order", draft_version = d.draft_version + 1, draft_updated_at = now(), updated_by = 'studio'
             FROM changed c WHERE d.kind = $1 AND d.id = c.id AND c.version IS NOT NULL AND (SELECT n FROM stale) = 0 RETURNING d.kind, d.id, d.draft),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT kind, id, 'save_draft', draft, $3 FROM (SELECT * FROM ins UNION ALL SELECT * FROM upd) w)
     SELECT (SELECT n FROM stale) AS stale`, [kind, JSON.stringify(rows), actor]);
  if (result[0].stale > 0) return { ok: false, status: 409, error: 'Some items were changed somewhere else after you opened this page. Reload to get the latest version.' };
  const docs = await listDocs(kind);
  const issues: Record<string, Record<string, string[]>> = {};
  for (const d of docs) if (d.draft.status === 'published') { const iss = publishIssues(kind, d.id, d.draft); if (Object.keys(iss).length) issues[d.id] = iss; }
  return { ok: true, docs, issues };
}

const slug = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

/**
 * Publish documents at the given versions in ONE statement. Each document is validated in full; documents whose
 * draft status is 'draft' (collections) are taken offline. Draft-only images they use are published with them.
 */
export async function publishDocs(targets: { kind: DocKind; id: string; version: number }[], actor: string): Promise<{ ok: true; published: string[] } | Fail> {
  const docs = await Promise.all(targets.map((t) => getDoc(t.kind, t.id)));
  const input: { kind: string; id: string; version: number; published: any }[] = [];
  const fields: Record<string, string[]> = {};
  for (const [i, t] of targets.entries()) {
    const doc = docs[i];
    if (!doc) return { ok: false, status: 404, error: 'Some content no longer exists. Reload.' };
    if (doc.version !== t.version) return conflict(t.kind, t.id);
    const offline = (t.kind === 'gallery_pair' || t.kind === 'media_entry') && doc.draft.status !== 'published';
    if (offline) { input.push({ kind: t.kind, id: t.id, version: t.version, published: null }); continue; }
    const r = schemaFor(t.kind, t.id).safeParse(finalize(t.kind, doc.draft));
    if (!r.success) { for (const iss of r.error.issues) (fields[`${t.id}:${iss.path.join('.')}`] ??= []).push(friendly(iss)); continue; }
    input.push({ kind: t.kind, id: t.id, version: t.version, published: r.data });
  }
  if (Object.keys(fields).length) return { ok: false, status: 422, error: 'Some fields need attention before publishing.', fields };
  // Gallery pairs: both photos must share a shape, or the pair would jump when it switches.
  const liveDocs = input.filter((x) => x.published);
  const refs = assetRefs(liveDocs.map((x) => x.published));
  const assets = refs.length ? await (await db()).query<{ id: string; draft: any; published: any; draft_version: number }>(
    `SELECT id, draft, published, draft_version FROM content_documents WHERE kind = 'asset' AND id = ANY($1::text[])`, [refs]) : [];
  const byId = new Map(assets.map((a) => [a.id, a]));
  const missing = refs.filter((r) => !byId.has(r));
  if (missing.length) return { ok: false, status: 422, error: `Unknown images: ${missing.join(', ')}` };
  for (const x of liveDocs.filter((x) => x.kind === 'gallery_pair')) {
    const a = (byId.get(x.published.india)?.published ?? byId.get(x.published.india)?.draft), b = (byId.get(x.published.netherlands)?.published ?? byId.get(x.published.netherlands)?.draft);
    if (a && b && Math.abs(a.width / a.height - b.width / b.height) > 0.02)
      fields[`${x.id}:netherlands`] = ['The two photos have different shapes. Upload one again with “Match the shape of the other photo”.'];
  }
  if (Object.keys(fields).length) return { ok: false, status: 422, error: 'Some fields need attention before publishing.', fields };
  for (const a of assets) {
    if (a.published !== null) continue;
    const ok = S.asset.safeParse(a.draft);
    if (!ok.success) return { ok: false, status: 422, error: `Add a description (alt text) to the image “${a.draft?.upload?.filename ?? a.id}” in Images before publishing.` };
    input.push({ kind: 'asset', id: a.id, version: a.draft_version, published: ok.data });
  }
  const res = await (await db()).query<{ stale: number; n: number }>(
    `WITH input AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(kind text, id text, version int, published jsonb)),
     stale AS (SELECT count(*)::int AS n FROM input i LEFT JOIN content_documents d ON d.kind = i.kind AND d.id = i.id AND d.draft_version = i.version WHERE d.id IS NULL),
     upd AS (UPDATE content_documents d SET published = i.published,
               published_version = CASE WHEN i.published IS NULL THEN NULL ELSE d.draft_version END,
               published_at = CASE WHEN i.published IS NULL THEN NULL ELSE now() END, updated_by = 'studio'
             FROM input i WHERE d.kind = i.kind AND d.id = i.id AND (SELECT n FROM stale) = 0
               AND (d.published IS DISTINCT FROM i.published OR d.published_version IS DISTINCT FROM d.draft_version)
             RETURNING d.kind, d.id, d.published),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor)
             SELECT kind, id, CASE WHEN published IS NULL THEN 'unpublish' ELSE 'publish' END, published, $2 FROM upd)
     SELECT (SELECT n FROM stale) AS stale, (SELECT count(*)::int FROM upd) AS n`, [JSON.stringify(input), actor]);
  if (res[0].stale > 0) return { ok: false, status: 409, error: 'Something changed while publishing. Reload and try again.' };
  return { ok: true, published: input.map((x) => `${x.kind}:${x.id}`) };
}
