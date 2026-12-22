#!/usr/bin/env node
// Milestone 3A acceptance: one complete editing journey against a DISPOSABLE database (PGlite in a temp
// folder, never Neon), through the real built server (node dist/server/entry.mjs) over HTTP.
// Usage: npm run build && npm run test:studio      (add -- --keep to leave the temp folder for inspection)
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { randomBytes, scrypt } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { connect } from '../db/client.mjs';
import { migrate } from '../db/migrate.mjs';
import { push } from '../db/push.mjs';

const dir = mkdtempSync(join(tmpdir(), 'jp-studio-'));
const DATABASE_URL = `pglite:${join(dir, 'db')}`;
const PORT = 4410 + Math.floor(Math.random() * 400), BASE = `http://127.0.0.1:${PORT}`;
const EMAIL = 'owner@studio.test', PASSWORD = randomBytes(18).toString('base64url');
const TITLE = `Journey test ${randomBytes(3).toString('hex')}`;
const PHRASE = `zephyr-${randomBytes(4).toString('hex')}`, PHRASE2 = `quillon-${randomBytes(4).toString('hex')}`;
const results = []; let section = '';
const ok = (name, cond, detail = '') => { results.push([cond ? 'PASS' : 'FAIL', `${section} · ${name}`, detail]); if (!cond) console.log('FAIL', section, name, detail); };
const step = (s) => { section = s; console.log(`\n== ${s}`); };

const hash = (pw) => new Promise((res, rej) => { const salt = randomBytes(16); scrypt(pw, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
  (e, k) => (e ? rej(e) : res(['scrypt', 2 ** 17, 8, 1, salt.toString('base64url'), k.toString('base64url')].join(':')))); });
const env = { ...process.env, DATABASE_URL, HOST: '127.0.0.1', PORT: String(PORT), STUDIO_OWNER_EMAIL: EMAIL, STUDIO_OWNER_PASSWORD_HASH: await hash(PASSWORD) };
delete env.VERCEL;

async function withDb(fn) { const db = await connect(DATABASE_URL); try { return await fn(db); } finally { await db.close(); } }
let server;
async function start() {
  server = spawn(process.execPath, ['dist/server/entry.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stderr.on('data', (d) => { const s = String(d); if (!/ExperimentalWarning/.test(s)) process.stderr.write(`[server] ${s}`); });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/studio/login`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('server did not start');
}
async function stop() { if (!server) return; const exited = new Promise((r) => server.once('exit', r)); server.kill('SIGTERM'); await exited; server = undefined; }

// --- tiny HTTP client with a cookie jar
function client(name) {
  let cookie = '';
  return {
    name, get cookie() { return cookie; }, set cookie(v) { cookie = v; },
    async req(path, { method = 'GET', json, form, origin = true, headers = {} } = {}) {
      const h = { ...headers }; if (cookie) h.cookie = cookie;
      if (method !== 'GET' && origin) h.origin = BASE;
      let body; if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
      if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
      const res = await fetch(BASE + path, { method, headers: h, body, redirect: 'manual' });
      for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); if (pair.startsWith('jp_studio=')) cookie = /=(deleted)?$/.test(pair) || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) ? '' : pair; }
      const text = await res.text();
      let data; try { data = JSON.parse(text); } catch {}
      return { status: res.status, location: res.headers.get('location'), headers: res.headers, text, json: data };
    },
  };
}
const anon = client('anon'), owner = client('owner'), second = client('second');
const signIn = (c, password = PASSWORD, xff) => c.req('/api/studio/session', { method: 'POST', form: { email: EMAIL, password, next: '/studio/stories' }, headers: xff ? { 'x-forwarded-for': xff } : {} });

try {
  step('1 · seed + migration parity');
  const baseline = await withDb(async (db) => {
    await migrate(db);
    const first = await push(db);
    const snap = async () => ({
      counts: await db.query(`SELECT kind, count(*)::int AS total, count(published)::int AS published FROM content_documents GROUP BY kind ORDER BY kind`),
      slugs: (await db.query(`SELECT published->>'slug' AS s FROM content_documents WHERE kind = 'story' AND published IS NOT NULL ORDER BY 1`)).map((r) => r.s),
      drafts: (await db.query(`SELECT kind, id FROM content_documents WHERE published IS NULL ORDER BY 1, 2`)).map((r) => `${r.kind}:${r.id}`),
    });
    const a = await snap();
    const second = await push(db);
    const b = await snap();
    ok('first seed imports every document', first.docs.length === 250, `${first.docs.length} documents`);
    ok('second seed run changes nothing', second.changed === 0 && JSON.stringify(a) === JSON.stringify(b), `${second.changed} changed`);
    const expectedDrafts = [
      'media_entry:alfrik-2025', 'media_entry:india-insight-festival', 'story:eavesdropping',
      'story:the-hazing-ritual', 'story:the-heart-of-valentines-day',
    ];
    ok('28 stories published, retired stories and media drafts private', a.slugs.length === 28 && a.drafts.join() === expectedDrafts.join(), a.drafts.join(', '));
    return a;
  });

  step('2 · public site before any edit');
  await start();
  const idx = await anon.req('/search-index.json');
  ok('search index lists the 28 published stories', idx.json?.length === 28);
  const practice = idx.json?.filter((story) => story.collection === 'beyond-the-work');
  ok('In Practice contains the two replacement articles', practice?.map((story) => story.slug).join() === 'my-colleague-is-acting-strange,being-betrayed');
  let bad = [];
  for (const slug of baseline.slugs) { const r = await anon.req(`/blog/${slug}`); if (r.status !== 200) bad.push(`${slug}:${r.status}`); }
  ok('every published story URL answers 200', bad.length === 0, bad.join(' '));
  ok('home and blog index render', (await anon.req('/')).status === 200 && (await anon.req('/blog/')).status === 200);
  ok('unknown story is a 404', (await anon.req('/blog/not-a-story')).status === 404);

  step('3 · owner access');
  for (const p of ['/studio', '/studio/stories', '/studio/stories/new', '/studio/stories/eavesdropping', '/studio/stories/eavesdropping/preview']) {
    const r = await anon.req(p);
    ok(`logged out ${p} → sign-in`, r.status === 303 && r.location?.startsWith('/studio/login'), `${r.status} ${r.location}`);
  }
  for (const [m, p, json] of [['GET', '/api/studio/stories/eavesdropping'], ['PUT', '/api/studio/stories/eavesdropping', { version: 1, story: {} }], ['POST', '/api/studio/stories/eavesdropping/publish', { version: 1 }], ['POST', '/api/studio/stories/eavesdropping/unpublish', {}], ['POST', '/api/studio/stories', { title: 'x', collection: 'beyond-the-work' }]]) {
    const r = await anon.req(p, { method: m, json });
    ok(`logged out ${m} ${p} → 401`, r.status === 401, String(r.status));
  }
  const login = await anon.req('/studio/login');
  ok('sign-in page is private (no-store, noindex)', login.status === 200 && /no-store/.test(login.headers.get('cache-control')) && /noindex/.test(login.headers.get('x-robots-tag')));
  let r = await signIn(anon, 'wrong-password-123');
  ok('wrong password → generic error', r.status === 303 && r.location.includes('error=failed') && !anon.cookie);
  const throttle = client('throttle');
  for (let i = 0; i < 5; i++) await signIn(throttle, 'nope-nope-nope', '203.0.113.9');
  r = await signIn(throttle, PASSWORD, '203.0.113.9');
  ok('5 failures from one address → throttled, even with the right password', r.location?.includes('error=throttled') && !throttle.cookie, r.location);
  r = await owner.req('/api/studio/session', { method: 'POST', form: { email: EMAIL, password: PASSWORD }, origin: false });
  ok('cross-site sign-in post refused', r.location?.includes('error=origin') && !owner.cookie);
  r = await signIn(owner);
  ok('correct sign-in → session cookie', r.status === 303 && r.location === '/studio/stories' && owner.cookie.startsWith('jp_studio='));
  const cookieFlags = (await (async () => { const res = await fetch(`${BASE}/api/studio/session`, { method: 'POST', redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: EMAIL, password: PASSWORD }) }); return res.headers.getSetCookie().join(';'); })());
  ok('cookie is HttpOnly, SameSite=Lax', /HttpOnly/i.test(cookieFlags) && /SameSite=Lax/i.test(cookieFlags));
  await signIn(second);
  const list = await owner.req('/studio/stories');
  ok('story list shows title, collection, status', list.status === 200 && list.text.includes('Eavesdropping') && list.text.includes('Beyond') && list.text.includes('Published') && /no-store/.test(list.headers.get('cache-control')));
  ok('no secrets in responses', !list.text.includes(env.STUDIO_OWNER_PASSWORD_HASH) && !list.text.includes(PASSWORD) && !list.text.includes(DATABASE_URL));
  r = await owner.req('/api/studio/stories/eavesdropping', { method: 'PUT', json: { version: 1, story: {} }, origin: false });
  ok('signed-in JSON write without Origin → 403', r.status === 403);

  step('4 · create a test story (private draft)');
  r = await owner.req('/api/studio/stories', { method: 'POST', form: { title: TITLE, collection: 'beyond-the-work' } });
  const id = r.location?.match(/\/studio\/stories\/([a-z0-9-]+)/)?.[1];
  ok('create → editor', r.status === 303 && !!id, r.location);
  r = await owner.req('/api/studio/stories', { method: 'POST', form: { title: '   ', collection: 'beyond-the-work' } });
  ok('create without a title → error shown', r.location?.includes('/studio/stories/new?error='));
  const editor = await owner.req(`/studio/stories/${id}`);
  ok('editor opens with the draft', editor.status === 200 && editor.text.includes(TITLE));
  let doc = (await owner.req(`/api/studio/stories/${id}`)).json;
  const imgs = JSON.parse(readFileSync('src/content/assets/assets.json', 'utf8')).filter((a) => a.kind === 'image');
  const img = imgs.find((a) => a.id.startsWith('story-'))?.id ?? imgs[0].id;
  r = await owner.req(`/api/studio/stories/${id}/publish`, { method: 'POST', json: { version: doc.version } });
  ok('publishing an incomplete draft → 422 with field messages', r.status === 422 && r.json.fields?.excerpt && r.json.fields?.mainImage, JSON.stringify(r.json.fields));
  const body = (phrase) => [{ type: 'heading', text: 'A heading' }, { type: 'paragraph', text: `The unique phrase is ${phrase}.` }, { type: 'quote', text: 'A pull quote' }, { type: 'list', items: ['one', 'two'] }, { type: 'figure', layout: 'single', images: [img] }];
  const story = (phrase, extra = {}) => ({ title: TITLE, excerpt: `Test excerpt ${phrase}`, collection: 'beyond-the-work', mainImage: img, body: body(phrase), ...extra });
  r = await owner.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { version: doc.version, story: story(PHRASE) } });
  ok('save draft', r.status === 200 && r.json.doc.version === doc.version + 1);
  doc = r.json.doc;
  ok('all block types round-trip', isDeepStrictEqual(doc.draft.body, body(PHRASE)));
  const pub = async () => ({ story: await anon.req(`/blog/${id}`), search: await anon.req('/search-index.json'), home: await anon.req('/'), blog: await anon.req('/blog/') });
  let p = await pub();
  ok('draft not public: story URL 404', p.story.status === 404);
  ok('draft not public: not in search, home or blog', !p.search.text.includes(PHRASE) && !p.home.text.includes(PHRASE) && !p.blog.text.includes(PHRASE));
  r = await anon.req(`/studio/stories/${id}/preview`);
  ok('preview needs sign-in', r.status === 303);
  r = await owner.req(`/studio/stories/${id}/preview`);
  ok('owner preview renders the draft with the article renderer', r.status === 200 && r.text.includes(PHRASE) && r.text.includes('article__body') && /no-store/.test(r.headers.get('cache-control')));

  step('5 · publish');
  r = await owner.req(`/api/studio/stories/${id}/publish`, { method: 'POST', json: { version: doc.version - 1 } });
  ok('publish with a stale version → 409', r.status === 409);
  const t0 = Date.now();
  r = await owner.req(`/api/studio/stories/${id}/publish`, { method: 'POST', json: { version: doc.version } });
  ok('publish → ok, refresh reported', r.status === 200 && r.json.live?.failed?.length === 0, JSON.stringify(r.json.live));
  doc = r.json.doc;
  p = await pub();
  const searchMs = Date.now() - t0;
  ok('story URL live with the text', p.story.status === 200 && p.story.text.includes(PHRASE));
  ok('in search immediately', p.search.json.some((e) => e.id === id && e.text.includes(PHRASE)), `${searchMs} ms after publish`);
  const card = p.blog.text.match(new RegExp(`<article[^>]*data-story-id="${id}"[^>]*>`))?.[0] ?? '';
  ok('on the blog listing in the right collection', card.includes('data-collection="beyond-the-work"'));
  ok('on the home page (newest first)', p.home.text.includes(`/blog/${id}`));
  const other = baseline.slugs.find((s) => s !== id);
  ok('in “More stories” on other articles', (await anon.req(`/blog/${other}`)).text.includes(`/blog/${id}`));

  step('6 · edit after publishing');
  r = await owner.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { version: doc.version, story: story(PHRASE2) } });
  ok('save the next draft', r.status === 200); doc = r.json.doc;
  p = await pub();
  ok('public still serves the published text', p.story.text.includes(PHRASE) && !p.story.text.includes(PHRASE2) && !p.search.text.includes(PHRASE2));
  r = await owner.req(`/studio/stories/${id}/preview`);
  ok('preview shows the new draft', r.text.includes(PHRASE2) && !r.text.includes(PHRASE));
  ok('list shows “unpublished changes”', (await owner.req('/studio/stories')).text.includes('unpublished changes'));
  r = await owner.req(`/api/studio/stories/${id}/publish`, { method: 'POST', json: { version: doc.version } });
  ok('publish the revision', r.status === 200); doc = r.json.doc;
  p = await pub();
  ok('old text dropped out everywhere', p.story.text.includes(PHRASE2) && !p.story.text.includes(PHRASE) && p.search.text.includes(PHRASE2) && !p.search.text.includes(PHRASE));

  step('7 · competing saves + invalid input');
  const a = await owner.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { version: doc.version, story: story(PHRASE2, { subtitle: 'tab A' }) } });
  const b = await second.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { version: doc.version, story: story(PHRASE2, { subtitle: 'tab B' }) } });
  ok('two saves from the same version: first wins, second → 409', a.status === 200 && b.status === 409 && b.json.currentVersion === a.json.doc.version);
  doc = a.json.doc;
  ok('the losing save did not overwrite', doc.draft.subtitle === 'tab A');
  for (const [label, s, code] of [['unknown collection', story(PHRASE2, { collection: 'nope' }), 422], ['unknown image', story(PHRASE2, { mainImage: 'no-such-image' }), 422], ['bad block type', story(PHRASE2, { body: [{ type: 'script', text: 'x' }] }), 422], ['empty title', story(PHRASE2, { title: '' }), 422]]) {
    r = await owner.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { version: doc.version, story: s } });
    ok(`invalid input: ${label} → ${code}`, r.status === code, String(r.status));
  }
  ok('invalid input: missing version → 400', (await owner.req(`/api/studio/stories/${id}`, { method: 'PUT', json: { story: story(PHRASE2) } })).status === 400);
  ok('invalid input: unknown story → 404', (await owner.req('/api/studio/stories/no-such-story', { method: 'PUT', json: { version: 1, story: story(PHRASE2) } })).status === 404);
  ok('invalid input: malformed id → 404', (await owner.req('/api/studio/stories/..%2Fetc', { method: 'PUT', json: { version: 1, story: story(PHRASE2) } })).status === 404);
  ok('failed saves left the draft intact', (await owner.req(`/api/studio/stories/${id}`)).json.version === doc.version);

  step('8 · unpublish');
  r = await owner.req(`/api/studio/stories/${id}/unpublish`, { method: 'POST', json: {} });
  ok('unpublish → ok', r.status === 200 && r.json.doc.isPublished === false);
  p = await pub();
  ok('direct route 404', p.story.status === 404);
  ok('gone from home, blog and search', !p.home.text.includes(`/blog/${id}`) && !p.blog.text.includes(`data-story-id="${id}"`) && !p.search.text.includes(id));
  ok('gone from “More stories”', !(await anon.req(`/blog/${other}`)).text.includes(`/blog/${id}`));
  ok('unpublishing twice → 409', (await owner.req(`/api/studio/stories/${id}/unpublish`, { method: 'POST', json: {} })).status === 409);
  r = await owner.req(`/api/studio/stories/eavesdropping`);
  const owned = r.json; // an imported story edited by the owner, to prove the seed keeps owner edits
  r = await owner.req('/api/studio/stories/eavesdropping', { method: 'PUT', json: { version: owned.version, story: { ...owned.draft, title: `Eavesdropping ${PHRASE2}` } } });
  ok('owner edits an imported story (draft only)', r.status === 200);

  step('9 · sign-out');
  const kept = second.cookie;
  r = await second.req('/api/studio/session/end', { method: 'POST' });
  ok('sign-out → sign-in page, cookie cleared', r.status === 303 && r.location.includes('signed-out') && !second.cookie);
  second.cookie = kept;
  ok('the old session token no longer works', (await second.req('/studio/stories')).status === 303);

  step('10 · restart + expiry + seed re-run');
  await stop();
  const third = client('third');
  await withDb(async (db) => {
    const seed = await push(db);
    ok('seed re-run keeps the owner’s edits', seed.skipped >= 2 && (await db.query(`SELECT draft->>'title' AS t FROM content_documents WHERE kind='story' AND id='eavesdropping'`))[0].t.includes(PHRASE2), `${seed.skipped} owner-edited documents kept, ${seed.changed} changed`);
    ok('seed re-run does not resurrect the unpublished story', (await db.query(`SELECT published FROM content_documents WHERE kind='story' AND id=$1`, [id]))[0].published === null);
  });
  await start();
  await signIn(third);
  await stop();
  await withDb((db) => db.query(`UPDATE studio_sessions SET expires_at = now() - interval '1 second' WHERE token_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')`, [third.cookie.split('=')[1]]));
  await start();
  ok('after restart: session still valid', (await owner.req('/studio/stories')).status === 200);
  ok('expired session → sign-in', (await third.req('/studio/stories')).status === 303);
  r = await owner.req(`/api/studio/stories/${id}`);
  ok('after restart: draft and status persisted', r.json.draft.body[1].text.includes(PHRASE2) && r.json.isPublished === false && r.json.draft.subtitle === 'tab A');
  p = await pub();
  ok('after restart: still not public', p.story.status === 404 && !p.search.text.includes(id));
  await stop();

  step('11 · clean up the test fixture');
  await withDb(async (db) => {
    await db.query(`DELETE FROM content_documents WHERE kind = 'story' AND id = $1`, [id]);
    await db.query(`UPDATE content_documents SET updated_by = 'import' WHERE kind = 'story' AND id = 'eavesdropping'`);
    await push(db);
    const after = {
      counts: await db.query(`SELECT kind, count(*)::int AS total, count(published)::int AS published FROM content_documents GROUP BY kind ORDER BY kind`),
      slugs: (await db.query(`SELECT published->>'slug' AS s FROM content_documents WHERE kind = 'story' AND published IS NOT NULL ORDER BY 1`)).map((r) => r.s),
    };
    ok('counts and published slugs back to the baseline', JSON.stringify(after.counts) === JSON.stringify(baseline.counts) && JSON.stringify(after.slugs) === JSON.stringify(baseline.slugs));
    ok('no revisions left for the test story', (await db.query(`SELECT count(*)::int AS n FROM content_revisions WHERE id = $1`, [id]))[0].n === 0);
  });
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await stop();
  if (!process.argv.includes('--keep')) rmSync(dir, { recursive: true, force: true }); else console.log('kept', dir);
}
console.log('');
results.forEach((r) => console.log(r.join(' | ')));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`${results.length - failed} pass / ${results.length}`);
process.exit(failed ? 1 : 0);
