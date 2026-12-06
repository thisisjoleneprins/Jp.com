#!/usr/bin/env node
// Apply db/migrations/*.sql in order (idempotent). Usage: DATABASE_URL=… node scripts/db/migrate.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { connect } from './client.mjs';

export async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query('SELECT version FROM schema_migrations')).map((r) => r.version));
  const files = readdirSync('db/migrations').filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    await db.exec(readFileSync(`db/migrations/${f}`, 'utf8'));
    await db.query('INSERT INTO schema_migrations (version) VALUES ($1)', [f]);
    console.log('applied', f);
  }
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connect();
  await migrate(db); console.log('migrations up to date'); await db.close();
}
