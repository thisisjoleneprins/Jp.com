/** Studio view of the asset library: every asset document, drafts included (new uploads are drafts). */
import { z } from 'astro/zod';
import * as S from '../schema';

/** Drafts may still lack alt text (a new upload); publishing requires it. */
export const draftAsset = S.asset.extend({ alt: z.string() });
import { db } from './db';
import { pick } from '../media';

export interface LibraryImage { needsAlt: boolean; id: string; alt: string; credit: string; w: number; h: number; color: string; thumb: string; published: boolean; changed: boolean; focus?: { x: number; y: number } }

export async function libraryImages(): Promise<LibraryImage[]> {
  const rows = await (await db()).query<{ id: string; draft: any; is_published: boolean; draft_version: number; published_version: number | null; draft_updated_at: string }>(
    `SELECT id, draft, published IS NOT NULL AS is_published, draft_version, published_version, draft_updated_at
     FROM content_documents WHERE kind = 'asset' AND draft->>'kind' = 'image' ORDER BY draft_updated_at DESC, sort_order NULLS LAST, id`);
  return rows.flatMap((r) => {
    const a = draftAsset.safeParse(r.draft);
    if (!a.success) return [];
    const x = a.data;
    return [{ needsAlt: !x.alt.trim(), id: x.id, alt: x.alt, credit: x.credit ?? '', w: x.width, h: x.height, color: x.color ?? '#ddd', focus: x.focus,
      thumb: x.sources.webp ? pick(x, 'webp', 320) : pick(x, 'jpg', 320), published: r.is_published, changed: r.is_published && r.draft_version !== r.published_version }];
  });
}

/** Draft-only images among these ids that can't go live yet (no alt text): returns readable problems. */
export async function draftImageProblems(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await (await db()).query<{ id: string; draft: any }>(
    `SELECT id, draft FROM content_documents WHERE kind = 'asset' AND id = ANY($1::text[]) AND published IS NULL`, [ids]);
  return rows.filter((r) => !S.asset.safeParse(r.draft).success).map((r) => `Add a description (alt text) to the image “${r.draft?.upload?.filename ?? r.id}” in Images before publishing.`);
}

/** Which of these ids are image assets in the library (draft or published). */
export async function existingImages(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await (await db()).query<{ id: string }>(
    `SELECT id FROM content_documents WHERE kind = 'asset' AND id = ANY($1::text[]) AND draft->>'kind' = 'image'`, [ids]);
  return new Set(rows.map((r) => r.id));
}
