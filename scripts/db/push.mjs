#!/usr/bin/env node
// Seed/import the committed content (src/content, the migration input) into the database.
// One atomic statement. Safe to re-run: documents the owner has changed in the Studio (updated_by <> 'import')
// are never touched; everything else is brought in line with the files. Stable ids are kept.
// Usage: npm run db:push [-- --dry-run]
import { connect } from './client.mjs';
import { migrate } from './migrate.mjs';
import { readContent } from './documents.mjs';

export async function push(db, { dryRun = false, dir = 'src/content' } = {}) {
  const docs = readContent(dir);
  const owned = await db.query(`SELECT kind, id FROM content_documents WHERE updated_by IS DISTINCT FROM 'import'`);
  if (dryRun) return { docs, skipped: owned.length, changed: 0 };
  const rows = JSON.stringify(docs.map((d) => ({ kind: d.kind, id: d.id, data: d.data, published: d.published ? d.data : null, sort_order: d.sort_order ?? null })));
  const result = await db.query(
    `WITH input AS (
       SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(kind text, id text, data jsonb, published jsonb, sort_order int)
     ), upserted AS (
       INSERT INTO content_documents AS d (kind, id, draft, published, sort_order, published_at, updated_by, draft_version, published_version)
       SELECT kind, id, data, published, sort_order, CASE WHEN published IS NULL THEN NULL ELSE now() END, 'import', 1,
              CASE WHEN published IS NULL THEN NULL ELSE 1 END
       FROM input
       ON CONFLICT (kind, id) DO UPDATE SET draft = EXCLUDED.draft, published = EXCLUDED.published, sort_order = EXCLUDED.sort_order,
         published_at = EXCLUDED.published_at, draft_updated_at = now(), updated_by = 'import',
         draft_version = d.draft_version + 1,
         published_version = CASE WHEN EXCLUDED.published IS NULL THEN NULL ELSE d.draft_version + 1 END
         WHERE d.updated_by = 'import'
           AND (d.draft IS DISTINCT FROM EXCLUDED.draft OR d.published IS DISTINCT FROM EXCLUDED.published OR d.sort_order IS DISTINCT FROM EXCLUDED.sort_order)
       RETURNING d.kind, d.id, d.draft
     ), logged AS (
       INSERT INTO content_revisions (kind, id, action, data, actor) SELECT kind, id, 'import', draft, 'import' FROM upserted RETURNING 1
     )
     SELECT count(*)::int AS changed FROM logged`,
    [rows],
  );
  return { docs, skipped: owned.length, changed: result[0].changed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  await migrate(db);
  const t0 = Date.now();
  const dryRun = process.argv.includes('--dry-run');
  const { docs, skipped, changed } = await push(db, { dryRun });
  const count = (k) => docs.filter((d) => d.kind === k).length;
  console.log(`${dryRun ? 'would import' : 'imported'} ${docs.length} documents (${changed} new or changed, ${skipped} owner-edited kept) in ${Date.now() - t0} ms:`,
    ['story', 'page', 'settings', 'author', 'gallery_pair', 'media_entry', 'asset'].map((k) => `${k} ${count(k)}`).join(', '));
  await db.close();
}
