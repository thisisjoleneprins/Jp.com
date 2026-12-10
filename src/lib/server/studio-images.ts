/** Studio media library (milestone 3B): upload, replace, alt text, credit, focus point, usage, publish, delete. */
import * as S from '../schema';
import { db } from './db';
import { mediaStore } from './media-store';
import { processImage, UploadError } from './image-pipeline';
import { randomBytes } from 'node:crypto';

export interface ImageDoc { id: string; draft: S.Asset; version: number; publishedVersion: number | null; isPublished: boolean; updatedAt: string }
export type Fail = { ok: false; status: number; error: string; fields?: Record<string, string[]>; usage?: Usage[] };
export interface Usage { kind: string; id: string; title: string; live: boolean; draft: boolean }

const COLS = 'id, draft, published, draft_version, published_version, draft_updated_at';
const toDoc = (r: any): ImageDoc => ({ id: r.id, draft: r.draft, version: r.draft_version, publishedVersion: r.published_version ?? null, isPublished: r.published != null, updatedAt: String(r.draft_updated_at) });

export async function getImage(id: string): Promise<ImageDoc | undefined> {
  if (!/^[a-z0-9-]+$/.test(id)) return undefined;
  const rows = await (await db()).query(`SELECT ${COLS} FROM content_documents WHERE kind = 'asset' AND id = $1`, [id]);
  return rows[0] ? toDoc(rows[0]) : undefined;
}

export async function usage(id: string): Promise<Usage[]> {
  const needle = `"${id}"`;
  const rows = await (await db()).query<{ kind: string; id: string; title: string | null; in_draft: boolean; in_live: boolean }>(
    `SELECT kind, id, coalesce(draft->>'title', draft->>'subject', draft->>'name', id) AS title,
            strpos(draft::text, $1) > 0 AS in_draft, coalesce(strpos(published::text, $1) > 0, false) AS in_live
     FROM content_documents WHERE kind <> 'asset' AND (strpos(draft::text, $1) > 0 OR strpos(coalesce(published::text, ''), $1) > 0)
     ORDER BY kind, id`, [needle]);
  return rows.map((r) => ({ kind: r.kind, id: r.id, title: r.title ?? r.id, live: r.in_live, draft: r.in_draft }));
}

const slugify = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';

async function storeAll(files: { key: string; body: Buffer; contentType: string }[]) {
  const store = mediaStore();
  for (let i = 0; i < files.length; i += 4) await Promise.all(files.slice(i, i + 4).map((f) => store.put(f.key, f.body, f.contentType)));
}

function parseAspect(v: unknown): [number, number] | undefined {
  const m = typeof v === 'string' && v.match(/^(\d{1,5}):(\d{1,5})$/);
  if (!m) return undefined;
  const a = [Number(m[1]), Number(m[2])] as [number, number];
  return a[0] > 0 && a[1] > 0 && a[0] / a[1] < 6 && a[1] / a[0] < 6 ? a : undefined;
}

export async function uploadImage(file: File, meta: { alt?: string; credit?: string; aspect?: string }, actor: string): Promise<{ ok: true; doc: ImageDoc } | Fail> {
  const id = `upload-${slugify(file.name)}-${randomBytes(3).toString('hex')}`;
  let processed;
  try { processed = await processImage(Buffer.from(await file.arrayBuffer()), { assetId: id, aspect: parseAspect(meta.aspect) }); }
  catch (e) { if (e instanceof UploadError) return { ok: false, status: 422, error: e.message }; throw e; }
  try { await storeAll(processed.files); } catch (e) { return { ok: false, status: 503, error: (e as Error).message.startsWith('No image storage') ? (e as Error).message : 'The image could not be stored. Nothing was changed — try again.' }; }
  const draft: S.Asset = {
    id, kind: 'image', src: processed.src, width: processed.width, height: processed.height, color: processed.color, sources: processed.sources,
    alt: (meta.alt ?? '').trim().slice(0, 300) || '', ...(meta.credit?.trim() ? { credit: meta.credit.trim().slice(0, 200) } : {}),
    upload: { filename: file.name.slice(0, 200), uploadedAt: new Date().toISOString(), bytes: file.size },
  } as S.Asset;
  const rows = await (await db()).query(
    `WITH ins AS (INSERT INTO content_documents (kind, id, draft, updated_by) VALUES ('asset', $1, $2::jsonb, 'studio') RETURNING ${COLS}),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'asset', id, 'save_draft', draft, $3 FROM ins)
     SELECT * FROM ins`, [id, JSON.stringify(draft), actor]);
  return { ok: true, doc: toDoc(rows[0]) };
}

/** Replace the file of an existing image. The new file is fully processed and stored before the draft changes, so a failure leaves the original in place. */
export async function replaceImage(id: string, version: number, file: File, meta: { aspect?: string }, actor: string): Promise<{ ok: true; doc: ImageDoc } | Fail> {
  const doc = await getImage(id);
  if (!doc) return { ok: false, status: 404, error: 'This image no longer exists.' };
  if (doc.draft.kind !== 'image') return { ok: false, status: 422, error: 'Only photos can be replaced here.' };
  if (doc.version !== version) return { ok: false, status: 409, error: 'This image was changed somewhere else. Reload and try again.' };
  let processed;
  try { processed = await processImage(Buffer.from(await file.arrayBuffer()), { assetId: id, aspect: parseAspect(meta.aspect), focus: doc.draft.focus }); }
  catch (e) { if (e instanceof UploadError) return { ok: false, status: 422, error: `${e.message} The current image is unchanged.` }; throw e; }
  try { await storeAll(processed.files); } catch { return { ok: false, status: 503, error: 'The new file could not be stored. The current image is unchanged — try again.' }; }
  const next = { ...doc.draft, src: processed.src, width: processed.width, height: processed.height, color: processed.color, sources: processed.sources,
    upload: { filename: file.name.slice(0, 200), uploadedAt: new Date().toISOString(), bytes: file.size } };
  return saveDraft(id, version, next, actor);
}

export async function saveImageMeta(id: string, version: number, input: { alt?: unknown; credit?: unknown; focus?: unknown }, actor: string): Promise<{ ok: true; doc: ImageDoc } | Fail> {
  const doc = await getImage(id);
  if (!doc) return { ok: false, status: 404, error: 'This image no longer exists.' };
  const alt = typeof input.alt === 'string' ? input.alt.trim().slice(0, 300) : doc.draft.alt;
  const credit = typeof input.credit === 'string' ? input.credit.trim().slice(0, 200) : doc.draft.credit;
  const f = input.focus as any;
  const focus = f && Number.isFinite(f.x) && Number.isFinite(f.y) ? { x: Math.round(Math.min(100, Math.max(0, f.x))), y: Math.round(Math.min(100, Math.max(0, f.y))) } : doc.draft.focus;
  const next: any = { ...doc.draft, alt };
  if (credit) next.credit = credit; else delete next.credit;
  if (focus) next.focus = focus; else delete next.focus;
  return saveDraft(id, version, next, actor);
}

async function saveDraft(id: string, version: number, next: unknown, actor: string): Promise<{ ok: true; doc: ImageDoc } | Fail> {
  const rows = await (await db()).query(
    `WITH upd AS (UPDATE content_documents SET draft = $3::jsonb, draft_version = draft_version + 1, draft_updated_at = now(), updated_by = 'studio'
                  WHERE kind = 'asset' AND id = $1 AND draft_version = $2 RETURNING ${COLS}),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'asset', id, 'save_draft', draft, $4 FROM upd)
     SELECT * FROM upd`, [id, version, JSON.stringify(next), actor]);
  return rows[0] ? { ok: true, doc: toDoc(rows[0]) } : { ok: false, status: 409, error: 'This image was changed somewhere else. Reload and try again.' };
}

export async function publishImage(id: string, version: number, actor: string): Promise<{ ok: true; doc: ImageDoc } | Fail> {
  const doc = await getImage(id);
  if (!doc) return { ok: false, status: 404, error: 'This image no longer exists.' };
  const r = S.asset.safeParse(doc.draft);
  if (!r.success) return { ok: false, status: 422, error: 'Add a description (alt text) before publishing — it is read aloud to blind visitors and shown if the image can’t load.', fields: { alt: ['Describe what the image shows.'] } };
  const rows = await (await db()).query(
    `WITH upd AS (UPDATE content_documents SET published = $3::jsonb, published_version = draft_version, published_at = now(), updated_by = 'studio'
                  WHERE kind = 'asset' AND id = $1 AND draft_version = $2 RETURNING ${COLS}),
     rev AS (INSERT INTO content_revisions (kind, id, action, data, actor) SELECT 'asset', id, 'publish', published, $4 FROM upd)
     SELECT * FROM upd`, [id, version, JSON.stringify(r.data), actor]);
  return rows[0] ? { ok: true, doc: toDoc(rows[0]) } : { ok: false, status: 409, error: 'This image was changed somewhere else. Reload and try again.' };
}

export async function deleteImage(id: string): Promise<{ ok: true } | Fail> {
  const doc = await getImage(id);
  if (!doc) return { ok: false, status: 404, error: 'This image no longer exists.' };
  const used = await usage(id);
  if (used.length) return { ok: false, status: 409, error: used.some((u) => u.live) ? 'This image is used on the live site, so it can’t be deleted. Replace it there first.' : 'This image is used in a draft. Remove it there first.', usage: used };
  const rows = await (await db()).query(
    `DELETE FROM content_documents d WHERE kind = 'asset' AND id = $1
       AND NOT EXISTS (SELECT 1 FROM content_documents o WHERE o.kind <> 'asset' AND (strpos(o.draft::text, $2) > 0 OR strpos(coalesce(o.published::text, ''), $2) > 0))
     RETURNING id`, [id, `"${id}"`]);
  if (!rows.length) return { ok: false, status: 409, error: 'This image was just put to use somewhere. It was not deleted.' };
  if (doc.draft.src.startsWith('/m/')) await mediaStore().removeAsset(id).catch(() => {}); // unreachable anyway once the document is gone
  return { ok: true };
}
