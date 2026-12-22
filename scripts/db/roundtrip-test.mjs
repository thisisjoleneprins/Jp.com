#!/usr/bin/env node
// Verifies the Neon foundation without an account: in-process Postgres (PGlite) ← migrate → push → pull,
// then compares the pulled snapshot with src/content (drafts must stay in the database only).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { connect } from './client.mjs';
import { migrate } from './migrate.mjs';
import { push } from './push.mjs';
import { pull } from './pull.mjs';
import { readContent } from './documents.mjs';

const db = await connect('pglite:memory');
const results = []; const ok = (name, cond, detail = '') => results.push([cond ? 'PASS' : 'FAIL', name, detail]);
await migrate(db);
ok('migrations re-run idempotently', (await migrate(db)).length > 0 && (await db.query('SELECT count(*)::int n FROM schema_migrations'))[0].n === (await migrate(db)).length);
const { docs } = await push(db);
ok('import', docs.length > 0, `${docs.length} documents`);
const again = await push(db);
const [{ r }] = await db.query('SELECT count(*)::int AS r FROM content_revisions');
ok('re-import is idempotent', again.changed === 0 && r === docs.length, `${r} revisions after two imports`);
await db.query(`UPDATE content_documents SET updated_by = 'studio', draft = jsonb_set(draft, '{title}', '"Owner edit"') WHERE kind = 'story' AND id = 'eavesdropping'`);
const third = await push(db);
const [{ t }] = await db.query(`SELECT draft->>'title' AS t FROM content_documents WHERE kind = 'story' AND id = 'eavesdropping'`);
ok('re-import keeps owner edits', third.skipped === 1 && t === 'Owner edit', `${third.skipped} kept`);
await db.query(`UPDATE content_documents SET updated_by = 'import' WHERE kind = 'story' AND id = 'eavesdropping'`);
await push(db);
const out = mkdtempSync(join(tmpdir(), 'jp-pull-'));
await pull(db, out);
const before = readContent('src/content'); const after = readContent(out);
const key = (d) => `${d.kind}:${d.id}`;
const pub = new Map(before.filter((d) => d.published).map((d) => [key(d), d.data]));
const got = new Map(after.map((d) => [key(d), d.data]));
const missing = [...pub.keys()].filter((k) => !got.has(k));
const changed = [...pub.keys()].filter((k) => got.has(k) && !isDeepStrictEqual(pub.get(k), got.get(k)));
const leaked = [...got.keys()].filter((k) => !pub.has(k));
ok('every published document round-trips unchanged', !missing.length && !changed.length, `${pub.size} published · missing ${missing.length} · changed ${changed.length} ${changed.slice(0, 3)}`);
ok('drafts stay in the database', !leaked.length, `${before.length - pub.size} draft documents held back`);
// publishing workflow on one story: unpublish → gone from snapshot; republish → back
const publicStory = 'my-colleague-is-acting-strange';
await db.query(`UPDATE content_documents SET published = NULL WHERE kind = 'story' AND id = $1`, [publicStory]);
const out2 = out; await pull(db, out2); // same folder: the stale file must be removed
ok('unpublished story leaves the snapshot', !readContent(out2).some((d) => d.kind === 'story' && d.id === publicStory));
const editedTitle = 'My Colleague Is Acting Strange (draft edit)';
await db.query(`UPDATE content_documents SET draft = jsonb_set(draft, '{title}', to_jsonb($2::text)) WHERE kind = 'story' AND id = $1`, [publicStory, editedTitle]);
await db.query(`UPDATE content_documents SET published = draft, published_at = now() WHERE kind = 'story' AND id = $1`, [publicStory]);
const out3 = out; await pull(db, out3);
ok('publishing a draft edit reaches the snapshot', readContent(out3).find((d) => d.id === publicStory)?.data.title === editedTitle);
let blocked = false; try { await db.query(`INSERT INTO content_documents (kind, id, draft) VALUES ('story', 'Bad Slug', '{}')`); } catch { blocked = true; }
ok('slug constraint enforced', blocked);
await db.close(); [out].forEach((d) => rmSync(d, { recursive: true, force: true }));
results.forEach((r) => console.log(r.join(' | ')));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`${results.length - failed} pass / ${results.length}`); process.exit(failed ? 1 : 0);
