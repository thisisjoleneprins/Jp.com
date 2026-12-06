#!/usr/bin/env node
// One-time import of the committed content (src/content) into Neon. Refuses to touch a non-empty store
// unless --force, so it can never overwrite edits made in the Studio.
// Usage: DATABASE_URL=… node scripts/db/push.mjs [--dry-run] [--force]
import { connect } from './client.mjs';
import { migrate } from './migrate.mjs';
import { readContent } from './documents.mjs';

export async function push(db, { force = false, dryRun = false, dir = 'src/content' } = {}) {
  const docs = readContent(dir);
  const [{ n }] = await db.query('SELECT count(*)::int AS n FROM content_documents');
  if (n > 0 && !force) throw new Error(`content_documents already holds ${n} rows — refusing to import (use --force deliberately)`);
  if (dryRun) return docs;
  for (const d of docs) {
    await db.query(
      `INSERT INTO content_documents (kind, id, draft, published, sort_order, published_at, updated_by)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, CASE WHEN $4::jsonb IS NULL THEN NULL ELSE now() END, 'import')
       ON CONFLICT (kind, id) DO UPDATE SET draft = EXCLUDED.draft, published = EXCLUDED.published, sort_order = EXCLUDED.sort_order,
         published_at = EXCLUDED.published_at, draft_updated_at = now(), updated_by = 'import'`,
      [d.kind, d.id, JSON.stringify(d.data), d.published ? JSON.stringify(d.data) : null, d.sort_order],
    );
    await db.query(`INSERT INTO content_revisions (kind, id, action, data, actor) VALUES ($1, $2, 'import', $3::jsonb, 'import')`, [d.kind, d.id, JSON.stringify(d.data)]);
  }
  return docs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  await migrate(db);
  const docs = await push(db, { force: process.argv.includes('--force'), dryRun: process.argv.includes('--dry-run') });
  const count = (k) => docs.filter((d) => d.kind === k).length;
  console.log(`${process.argv.includes('--dry-run') ? 'would import' : 'imported'} ${docs.length} documents:`,
    ['story', 'page', 'settings', 'author', 'gallery_pair', 'media_entry', 'asset'].map((k) => `${k} ${count(k)}`).join(', '));
  await db.close();
}
