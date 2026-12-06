#!/usr/bin/env node
// Import the committed content (src/content) into the database in one atomic statement (two round trips).
// Safe to re-run until the Studio exists: it refuses only when the database holds edits that were not made
// by an import, so it can never overwrite Studio work (use --force deliberately to do that).
// Usage: npm run db:push [-- --dry-run] [-- --force]
import { connect } from './client.mjs';
import { migrate } from './migrate.mjs';
import { readContent } from './documents.mjs';

export async function push(db, { force = false, dryRun = false, dir = 'src/content' } = {}) {
  const docs = readContent(dir);
  const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM content_documents WHERE updated_by IS DISTINCT FROM 'import'`);
  if (n > 0 && !force) throw new Error(`${n} documents were edited after the import — refusing to overwrite them (use --force deliberately)`);
  if (dryRun) return docs;
  const rows = JSON.stringify(docs.map((d) => ({ kind: d.kind, id: d.id, data: d.data, published: d.published ? d.data : null, sort_order: d.sort_order ?? null })));
  // One statement: upsert every document and log one 'import' revision per document that actually changed.
  await db.query(
    `WITH input AS (
       SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(kind text, id text, data jsonb, published jsonb, sort_order int)
     ), upserted AS (
       INSERT INTO content_documents (kind, id, draft, published, sort_order, published_at, updated_by)
       SELECT kind, id, data, published, sort_order, CASE WHEN published IS NULL THEN NULL ELSE now() END, 'import' FROM input
       ON CONFLICT (kind, id) DO UPDATE SET draft = EXCLUDED.draft, published = EXCLUDED.published, sort_order = EXCLUDED.sort_order,
         published_at = EXCLUDED.published_at, draft_updated_at = now(), updated_by = 'import'
         WHERE content_documents.draft IS DISTINCT FROM EXCLUDED.draft OR content_documents.published IS DISTINCT FROM EXCLUDED.published
           OR content_documents.sort_order IS DISTINCT FROM EXCLUDED.sort_order
       RETURNING kind, id, draft
     )
     INSERT INTO content_revisions (kind, id, action, data, actor) SELECT kind, id, 'import', draft, 'import' FROM upserted`,
    [rows],
  );
  return docs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  await migrate(db);
  const t0 = Date.now();
  const docs = await push(db, { force: process.argv.includes('--force'), dryRun: process.argv.includes('--dry-run') });
  const count = (k) => docs.filter((d) => d.kind === k).length;
  console.log(`${process.argv.includes('--dry-run') ? 'would import' : 'imported'} ${docs.length} documents in ${Date.now() - t0} ms:`,
    ['story', 'page', 'settings', 'author', 'gallery_pair', 'media_entry', 'asset'].map((k) => `${k} ${count(k)}`).join(', '));
  await db.close();
}
