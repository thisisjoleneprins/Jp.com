#!/usr/bin/env node
// Phase 6A · prepare the PREVIEW database (a separate Neon branch), never production.
//   PREVIEW_DATABASE_URL='postgresql://…' node scripts/launch/preview-db.mjs [--clear-private]
// 1. Refuses unless the URL is a Postgres URL whose Neon endpoint differs from every database URL in .env/.env.local
//    (production), and you confirm the endpoint id it shows (no password is ever printed).
// 2. Refuses if the branch holds private data (owner sessions, sign-in attempts, newsletter requests, campaigns) —
//    a copy of production. Use a schema-only branch, or --clear-private to delete those rows on THIS branch only.
// 3. Applies migrations 0001–0004 (additive, idempotent), loads the repository seed (owner edits are kept), then runs
//    the standard live verification against this branch and prints the migration history.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { connect } from '../db/client.mjs';
import { migrate } from '../db/migrate.mjs';
import { push } from '../db/push.mjs';

const url = process.env.PREVIEW_DATABASE_URL ?? '';
// PREVIEW_DB_DRY_RUN=1 lets the self-test use a throwaway local PGlite database ("pglite:<path>").
const dryRun = process.env.PREVIEW_DB_DRY_RUN === '1' && url.startsWith('pglite:');
const endpoint = (u) => { if (dryRun && u === url) return 'pglite-local.test'; try { return new URL(u.replace(/^postgres(ql)?:/, 'http:')).hostname.replace('-pooler.', '.'); } catch { return ''; } };
if (!dryRun && !/^postgres(ql)?:\/\//.test(url)) { console.error('Set PREVIEW_DATABASE_URL to the preview branch’s connection string (Neon → your project → Branches → preview → Connect).'); process.exit(2); }
const prodUrls = ['.env', '.env.local'].filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split('\n'))
  .map((l) => l.match(/^\s*[A-Z0-9_]+\s*=\s*['"]?(postgres(?:ql)?:\/\/[^'"\s]+)/)?.[1]).filter(Boolean);
const mine = endpoint(url);
if (!mine) { console.error('Could not read the host from PREVIEW_DATABASE_URL.'); process.exit(2); }
if (prodUrls.some((u) => endpoint(u) === mine)) { console.error(`REFUSED: ${mine} is the database in your .env/.env.local (production). Create a separate preview branch.`); process.exit(3); }
const epId = mine.split('.')[0];
console.log(`Preview database endpoint: ${mine}`);
console.log(`Production endpoint(s) in .env/.env.local: ${[...new Set(prodUrls.map(endpoint))].join(', ') || '(none found)'}`);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const typed = await new Promise((r) => rl.question(`Type the preview endpoint id (${epId}) to continue: `, r));
rl.close();
if (typed.trim() !== epId) { console.error('Not confirmed. Nothing was changed.'); process.exit(4); }

const db = await connect(url);
try {
  const tables = new Set((await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`)).map((r) => r.table_name));
  const priv = ['studio_sessions', 'studio_login_failures', 'newsletter_requests', 'newsletter_campaigns', 'newsletter_test_sends', 'newsletter_campaign_events'].filter((t) => tables.has(t));
  const counts = {};
  for (const t of priv) counts[t] = (await db.query(`SELECT count(*)::int AS n FROM ${t}`))[0].n;
  const dirty = Object.entries(counts).filter(([, n]) => n > 0);
  if (dirty.length) {
    console.log(`This branch holds private rows: ${dirty.map(([t, n]) => `${t} ${n}`).join(', ')}`);
    if (!process.argv.includes('--clear-private')) { console.error('REFUSED: use a schema-only branch, or re-run with --clear-private to delete these rows on this preview branch only.'); process.exit(5); }
    for (const [t] of dirty) await db.query(`DELETE FROM ${t}`);
    if (tables.has('content_documents')) await db.query(`UPDATE content_documents SET newsletter_holds = '{}' WHERE cardinality(newsletter_holds) > 0`).catch(() => {});
    console.log('Private rows deleted on the preview branch.');
  }
  await migrate(db);
  const seeded = await push(db);
  console.log(`seed: ${seeded.changed ?? 0} documents written from the repository, ${seeded.skipped ?? 0} owner-edited documents kept`);
  const hist = await db.query(`SELECT version, applied_at FROM schema_migrations ORDER BY version`);
  console.log('migration history:'); for (const h of hist) console.log(`  ${h.version}  ${new Date(h.applied_at).toISOString()}`);
  const need = ['0001_content.sql', '0002_studio.sql', '0003_newsletter.sql', '0004_newsletter_campaigns.sql'];
  if (!need.every((v) => hist.some((h) => h.version === v))) { console.error('FAIL: migrations 0001–0004 are not all recorded.'); process.exit(6); }
} finally { await db.close(); }
const v = spawnSync(process.execPath, ['scripts/db/verify-neon.mjs'], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
process.exit(v.status ?? 1);
