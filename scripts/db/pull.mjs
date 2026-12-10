#!/usr/bin/env node
// Export the PUBLISHED content from the database into a folder, in the src/content layout (never into src/content).
// Drafts never leave the database. With --if-configured it is a no-op when DATABASE_URL is unset, so local
// builds keep using the committed files. Refuses to write an empty snapshot.
// Usage: DATABASE_URL=… node scripts/db/pull.mjs [--if-configured] [--out <dir>]
import { connect, databaseUrl } from './client.mjs';
import { writeSnapshot } from './documents.mjs';

export async function pull(db, dir = 'src/content') {
  const rows = await db.query('SELECT kind, id, published, sort_order FROM content_documents WHERE published IS NOT NULL');
  if (!rows.some((r) => r.kind === 'story')) throw new Error('no published stories in the database — refusing to overwrite the content snapshot');
  for (const r of rows) if (typeof r.published === 'string') r.published = JSON.parse(r.published);
  return writeSnapshot(rows, dir);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!databaseUrl() && process.argv.includes('--if-configured')) {
    console.log('content: DATABASE_URL not set — using committed src/content'); process.exit(0);
  }
  const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : undefined;
  if (!out || out.replace(/\/$/, '') === 'src/content') { console.error('Usage: npm run db:pull -- --out <folder>  (src/content is the seed input and is never overwritten)'); process.exit(1); }
  const db = await connect();
  const { stories } = await pull(db, out);
  console.log(`content: pulled published snapshot from ${db.kind} (${stories} stories) → ${out}`);
  await db.close();
}
