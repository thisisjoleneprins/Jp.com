#!/usr/bin/env node
// End-to-end check against the live database: connection, schema, imported content vs src/content,
// and a write → publish → read → delete cycle on a throwaway document. Usage: npm run db:verify
import { connect, databaseUrl } from './client.mjs';
import { readContent } from './documents.mjs';

const url = databaseUrl();
if (!url) { console.error('FAIL | no database URL in the environment'); process.exit(1); }
const host = new URL(url.replace(/^postgres(ql)?:/, 'http:')).hostname;
const db = await connect(url);
const rows = []; const ok = (n, c, d = '') => rows.push([c ? 'PASS' : 'FAIL', n, d]);
const t0 = Date.now();
const [{ version }] = await db.query('SELECT version()');
ok('connect', true, `${db.kind} · ${host} · ${version.split(' ').slice(0, 2).join(' ')} · ${Date.now() - t0} ms`);
const tables = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`)).map((r) => r.table_name);
ok('schema', ['content_documents', 'content_revisions', 'schema_migrations'].every((t) => tables.includes(t)), tables.join(', '));
const byKind = await db.query(`SELECT kind, count(*)::int AS total, count(published)::int AS published FROM content_documents GROUP BY kind ORDER BY kind`);
ok('content imported', byKind.length === 7, byKind.map((r) => `${r.kind} ${r.published}/${r.total}`).join(', '));
const local = readContent('src/content').filter((d) => d.published);
const live = await db.query('SELECT kind, id FROM content_documents WHERE published IS NOT NULL');
const liveKeys = new Set(live.map((r) => `${r.kind}:${r.id}`));
const missing = local.filter((d) => !liveKeys.has(`${d.kind}:${d.id}`)).map((d) => `${d.kind}:${d.id}`);
ok('every published file is in the database', missing.length === 0, `${live.length} published in database · ${local.length} in src/content · missing ${missing.length} ${missing.slice(0, 3)}`);
const id = `zz-smoke-${Date.now()}`; const doc = { id, title: 'Smoke test' };
await db.query(`INSERT INTO content_documents (kind, id, draft, updated_by) VALUES ('story', $1, $2::jsonb, 'verify')`, [id, JSON.stringify(doc)]);
await db.query(`INSERT INTO content_revisions (kind, id, action, data, actor) VALUES ('story', $1, 'save_draft', $2::jsonb, 'verify')`, [id, JSON.stringify(doc)]);
await db.query(`UPDATE content_documents SET published = draft, published_at = now() WHERE kind = 'story' AND id = $1`, [id]);
const [back] = await db.query(`SELECT published->>'title' AS title FROM content_documents WHERE kind = 'story' AND id = $1`, [id]);
await db.query(`DELETE FROM content_documents WHERE kind = 'story' AND id = $1`, [id]);
const [{ n: left }] = await db.query(`SELECT count(*)::int AS n FROM content_revisions WHERE id = $1`, [id]);
ok('write → publish → read → delete', back?.title === 'Smoke test' && left === 0, 'throwaway document removed with its revisions');
await db.close();
rows.forEach((r) => console.log(r.join(' | ')));
const failed = rows.filter((r) => r[0] === 'FAIL').length;
console.log(`${rows.length - failed} pass / ${rows.length}`); process.exit(failed ? 1 : 0);
