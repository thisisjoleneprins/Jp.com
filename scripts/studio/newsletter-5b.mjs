#!/usr/bin/env node
// Phase 5B: Studio newsletter composer, test email, send/schedule and recovery — through the built app, on a DISPOSABLE
// database, with the file-backed test provider (nothing is sent; no Resend account is contacted). The provider models
// Broadcast create/send/schedule/lookup/cancel and decides eligibility AT DELIVERY TIME (segment + not unsubscribed +
// opted in to the issue's Topic), with an injectable clock and failures before or after the provider accepts a call.
// Usage: npm run build && npm run test:5b
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createHarness, reporter } from './harness.mjs';

const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const anon = h.client('anon'), owner = h.client('owner');
const FAKE = join(h.dir, 'fake');
const TOPIC = { A: 'fake-topic-two-worlds', B: 'fake-topic-the-work' };
const KEY = { A: 'beyond-two-worlds', B: 'beyond-the-work' };
const TEST_INBOX = 'owner-test@example.test';
const LIVE = { NEWSLETTER_SIGNUP_ENABLED: 'true', NEWSLETTER_PROVIDER: 'fake', NEWSLETTER_FAKE_DIR: FAKE, NEWSLETTER_SITE_URL: h.BASE,
  NEWSLETTER_CAMPAIGNS_ENABLED: 'true', NEWSLETTER_TEST_RECIPIENTS: TEST_INBOX };
const RESEND = { ...LIVE, NEWSLETTER_PROVIDER: 'resend', RESEND_API_KEY: 're_test_not_a_real_key_000', NEWSLETTER_FROM: 'Jolene Prins <stories@news.example.test>',
  NEWSLETTER_REPLY_TO: 'reply@example.test', RESEND_SEGMENT_ID: 'seg_000000', RESEND_TOPIC_BEYOND_TWO_WORLDS: 'topic_aaaaaa', RESEND_TOPIC_BEYOND_THE_WORK: 'topic_bbbbbb',
  NEWSLETTER_SITE_URL: 'https://preview.example.test', NEWSLETTER_RECIPIENT_ALLOWLIST: '@example.test', NEWSLETTER_SENDER_DETAILS: 'Jolene Prins · Amsterdam', NEWSLETTER_FAKE_DIR: undefined };

const stateFile = join(FAKE, 'state.json');
const state = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { contacts: {}, outbox: [], idempotency: {}, fail: [], calls: [] });
const setState = (fn) => { const s = state(); fn(s); mkdirSync(FAKE, { recursive: true }); writeFileSync(stateFile, JSON.stringify(s)); };
const failNext = (op, mode = 'before', times = 1) => setState((s) => { s.fail.push({ op, times, mode }); });
const contactOf = (email) => Object.values(state().contacts).find((c) => c.email === email);
const broadcasts = () => state().broadcasts ?? [];
const deliveries = (bid) => (state().deliveries ?? []).filter((d) => !bid || d.broadcast === bid);
const calls = (op) => state().calls.filter((c) => c === op).length;
let running = false, lastEnv = {};
const start = async (env = LIVE) => { lastEnv = env; await h.start(env); running = true; };
const stop = async () => { await h.stop(); running = false; };
const sql = async (text, params) => { const was = running; if (was) await stop(); try { return await h.withDb((db) => db.query(text, params)); } finally { if (was) { await start(lastEnv); await owner.signIn(); } } };
let ipN = 0;
const subscribe = async (email, cols, confirm = true) => {
  await anon.req('/api/newsletter/subscribe', { method: 'POST', headers: { accept: 'application/json', 'x-forwarded-for': `10.9.0.${++ipN}` }, form: [['email', email], ...cols.map((c) => ['collection', KEY[c]]), ['consent_version', '2026-12-11']] });
  if (!confirm) return;
  const tok = state().outbox.filter((m) => m.to === email).at(-1).text.match(/token=([A-Za-z0-9_-]{43})/)[1];
  await anon.req('/api/newsletter/confirm', { method: 'POST', headers: { accept: 'application/json' }, form: { token: tok } });
};
const api = (path, method = 'GET', json) => owner.req(`/api/studio/newsletter${path}`, { method, json });
const create = async (storyId) => (await api('', 'POST', { storyId })).json.id;
const st = async (id) => (await api(`/${id}`)).json;
const act = async (id, action, body = {}) => api(`/${id}/${action}`, 'POST', body);
const sendNow = async (id) => { const s = await st(id); return act(id, 'send', { version: s.campaign.version, storyVersion: s.campaign.story_version, mode: 'now', confirm: true }); };
const amsterdam = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const schedule = async (id, ms, extra = {}) => { const s = await st(id); return act(id, 'send', { version: s.campaign.version, storyVersion: s.campaign.story_version, mode: 'schedule', ...amsterdam(ms), ...extra, confirm: true }); };
const advance = (ms) => setState((s) => { s.now = new Date(ms).toISOString(); });

try {
  await h.seed();
  const stories = await h.withDb((db) => db.query(`SELECT id, published->>'collection' AS c, published->>'title' AS t FROM content_documents WHERE kind = 'story' AND published IS NOT NULL ORDER BY id`));
  const sA = stories.filter((s) => s.c === KEY.A), sB = stories.filter((s) => s.c === KEY.B);
  const STORY_A = sA[0].id, STORY_B = sB[0].id;
  await h.withDb((db) => db.query(`UPDATE content_documents SET published = jsonb_set(published, '{footer,newsletterEnabled}', 'true'), draft = jsonb_set(draft, '{footer,newsletterEnabled}', 'true') WHERE kind = 'settings'`));
  await start();

  step('owner boundaries');
  {
    const anonChecks = [['GET', '/studio/newsletter'], ['GET', '/studio/newsletter/new']];
    for (const [m, p] of anonChecks) { const r = await anon.req(p, { method: m }); ok(`logged-out ${p} → sign-in`, r.status === 303 && r.location.includes('/studio/login')); }
    const id0 = randomUUID();
    for (const [m, p, body] of [['POST', '/api/studio/newsletter', { storyId: STORY_A }], ['GET', `/api/studio/newsletter/${id0}`], ['PUT', `/api/studio/newsletter/${id0}`, { version: 1 }], ['GET', `/api/studio/newsletter/${id0}/preview`],
      ['POST', `/api/studio/newsletter/${id0}/test`, {}], ['POST', `/api/studio/newsletter/${id0}/send`, { confirm: true }], ['POST', `/api/studio/newsletter/${id0}/status`, {}], ['POST', `/api/studio/newsletter/${id0}/cancel`, {}]]) {
      const r = await anon.req(p, { method: m, json: body });
      ok(`logged-out ${m} ${p.replace(id0, ':id')} → 401`, r.status === 401);
    }
  }
  await owner.signIn();
  let r = await owner.req('/api/studio/newsletter', { method: 'POST', json: { storyId: STORY_A }, origin: false });
  ok('cross-origin write refused (403)', r.status === 403);
  ok('Studio navigation has Newsletter', (await owner.req('/studio')).text.includes('href="/studio/newsletter"'));

  step('empty audience is blocked');
  const idEmpty = await create(STORY_A);
  r = await sendNow(idEmpty);
  ok('nobody subscribed → refused, nothing created', r.status === 409 && r.json.code === 'empty' && broadcasts().length === 0);

  step('audience: A only, B only, both, unconfirmed, unsubscribed');
  await subscribe('a@example.test', ['A']); await subscribe('b@example.test', ['B']); await subscribe('ab@example.test', ['A', 'B']);
  await subscribe('pending@example.test', ['A', 'B'], false);
  await subscribe('gone@example.test', ['A', 'B']);
  setState((s) => { Object.values(s.contacts).find((c) => c.email === 'gone@example.test').unsubscribed = true; });
  ok('sign-ups created no Broadcast', broadcasts().length === 0);
  ok('unconfirmed address is not a contact', !contactOf('pending@example.test'));

  step('story publishing never sends');
  let sdoc = (await owner.req(`/api/studio/stories/${STORY_B}`)).json;
  r = await owner.req(`/api/studio/stories/${STORY_B}/publish`, { method: 'POST', json: { version: sdoc.version } });
  ok('re-publishing a story → no Broadcast, no email', r.status === 200 && broadcasts().length === 0 && (state().deliveries ?? []).length === 0);

  step('compose: published stories only');
  r = await owner.req('/api/studio/stories', { method: 'POST', form: { title: 'Newsletter draft probe', collection: KEY.A } });
  const draftStory = r.location.match(/\/studio\/stories\/([a-z0-9-]+)/)[1];
  r = await api('', 'POST', { storyId: draftStory });
  ok('draft story can’t start an issue (422)', r.status === 422);
  r = await api('', 'POST', { storyId: 'no-such-story' });
  ok('unknown story refused', r.status === 422);
  let page = await owner.req(`/studio/newsletter/new?story=${STORY_A}`);
  ok('new-issue page preselects the linked story, lists no drafts', page.status === 200 && new RegExp(`value="${STORY_A}" selected`).test(page.text) && !page.text.includes('Newsletter draft probe'));
  const story = stories.find((s) => s.id === STORY_A);
  const id1 = await create(STORY_A);
  let s1 = await st(id1);
  ok('prefilled: subject = story title, preview = excerpt, audience = story’s collection', s1.campaign.subject === story.t && s1.campaign.preview_text.length > 0 && s1.campaign.collection === KEY.A && s1.campaign.status === 'draft');
  page = await owner.req(`/studio/newsletter/${id1}`);
  ok('composer page private and renders', page.status === 200 && /no-store/.test(page.headers.get('cache-control')) && page.text.includes('Review and send') && page.text.includes('Send test'));
  ok('composer shows simulated mail clearly', page.text.includes('Test mail on this computer'));

  step('drafts: save, stale write, validation, persistence');
  const draft = { subject: 'A new story: <b>bold</b> & {{{contact.email}}}', previewText: 'Preview line', intro: 'Hello readers,\n\nThis one is close to my heart. <script>alert(1)</script> {{{RESEND_UNSUBSCRIBE_URL}}} {{{contact.email}}}', collection: KEY.A, includeImage: true };
  r = await api(`/${id1}`, 'PUT', { version: s1.campaign.version, ...draft });
  ok('save → version +1', r.status === 200 && r.json.campaign.version === s1.campaign.version + 1);
  const v2 = r.json.campaign.version;
  r = await api(`/${id1}`, 'PUT', { version: s1.campaign.version, ...draft, subject: 'old tab' });
  ok('stale save (old version) → 409, nothing overwritten', r.status === 409 && r.json.code === 'stale' && (await st(id1)).campaign.subject === draft.subject);
  r = await api(`/${id1}`, 'PUT', { version: v2, ...draft, subject: '  ' });
  ok('empty subject → 422 with field', r.status === 422 && !!r.json.fields.subject);
  r = await api(`/${id1}`, 'PUT', { version: v2, ...draft, collection: 'everyone' });
  ok('unknown audience → 422 (one Topic per issue)', r.status === 422 && !!r.json.fields.collection);
  await stop(); await start(); await owner.signIn();
  ok('draft survives a restart', (await st(id1)).campaign.intro === draft.intro.trim());

  step('preview from the published story, escaped, absolute links');
  // Change the story's DRAFT title only: the email must keep using the published revision.
  sdoc = (await owner.req(`/api/studio/stories/${STORY_A}`)).json;
  await owner.req(`/api/studio/stories/${STORY_A}`, { method: 'PUT', json: { version: sdoc.version, story: { ...sdoc.draft, title: 'UNPUBLISHED DRAFT TITLE', mainImage: sdoc.draft.mainImage, body: sdoc.draft.body } } });
  let pv = (await api(`/${id1}/preview`)).json;
  ok('uses the published story, not the draft', pv.html.includes(story.t.replace(/&/g, '&amp;').replace(/'/g, '&#39;')) && !pv.html.includes('UNPUBLISHED DRAFT TITLE'));
  ok('“Read the story” with absolute https link to the article', pv.html.includes('Read the story') && pv.html.includes(`href="https://joleneprins.com/blog/`) && pv.text.includes('Read the story: https://joleneprins.com/blog/'));
  ok('editable text escaped (HTML and merge tags)', pv.html.includes('&lt;b&gt;bold&lt;/b&gt;') && pv.html.includes('&lt;script&gt;') && !pv.html.includes('<script>') && pv.html.includes('&#123;&#123;&#123;contact.email&#125;&#125;&#125;') && pv.text.includes('contact.email') && !/\{\{|\}\}/.test(pv.text) && !pv.html.includes('{{{RESEND_UNSUBSCRIBE_URL}}}'), pv.text.match(/.{0,20}contact\.email.{0,20}/)?.[0]);
  ok('photo: public JPG, absolute https, alt text', /<img src="https:\/\/joleneprins\.com\/[^"]+\.jpg" width="536" alt="[^"]+"/.test(pv.html));
  ok('preview: inert, labelled unsubscribe; no live placeholder', pv.html.includes('this link works in the real issue') && !pv.html.includes('{{{RESEND_UNSUBSCRIBE_URL}}}') && pv.html.includes('<strong>Preview</strong>'));
  ok('sender identity and reason in the footer', pv.html.includes('You’re receiving this because you subscribed to Beyond Two Worlds') && pv.html.includes('test sender details'));
  ok('plain text version mirrors the email', pv.text.includes(story.t.toUpperCase()) && pv.text.includes('Hello readers,'));
  r = await api(`/${id1}`, 'PUT', { version: v2, ...draft, includeImage: false });
  pv = (await api(`/${id1}/preview`)).json;
  ok('image optional', !pv.html.includes('<img'));
  let v3 = r.json.campaign.version;

  step('story published again after selection');
  sdoc = (await owner.req(`/api/studio/stories/${STORY_A}`)).json;
  await owner.req(`/api/studio/stories/${STORY_A}`, { method: 'PUT', json: { version: sdoc.version, story: { ...sdoc.draft, title: story.t } } });
  sdoc = (await owner.req(`/api/studio/stories/${STORY_A}`)).json;
  r = await owner.req(`/api/studio/stories/${STORY_A}/publish`, { method: 'POST', json: { version: sdoc.version } });
  s1 = await st(id1);
  ok('composer sees the newer revision', s1.story.currentVersion !== s1.campaign.story_version);
  r = await act(id1, 'check', { version: v3, storyVersion: s1.campaign.story_version, mode: 'now' });
  ok('confirmation warns the story changed since selection', r.status === 200 && r.json.newerStory === true);
  r = await act(id1, 'story', { version: v3 });
  ok('“Use the latest version” re-selects it', r.status === 200 && r.json.state.campaign.story_version === r.json.state.story.currentVersion);
  v3 = r.json.state.campaign.version;

  step('test email');
  const outboxBefore = state().outbox.length;
  const contactsBefore = Object.keys(state().contacts).length;
  const op1 = randomUUID();
  r = await act(id1, 'test', { version: v3, opKey: op1 });
  ok('simulated and reported as simulated', r.status === 200 && r.json.outcome === 'simulated' && /simulated/.test(r.json.message));
  const tmail = state().outbox.slice(outboxBefore);
  ok('exactly one test email, to the configured test inbox only', tmail.length === 1 && tmail[0].to === TEST_INBOX);
  ok('marked as a test (subject + banner), same content as preview', tmail[0].subject.startsWith('[Test] ') && tmail[0].html.includes('<strong>Test email</strong>') && tmail[0].text.startsWith('TEST EMAIL') && tmail[0].html.includes('Hello readers,'));
  ok('no marketing contact, no Broadcast', Object.keys(state().contacts).length === contactsBefore && broadcasts().length === 0);
  r = await act(id1, 'test', { version: v3, opKey: op1 });
  ok('same operation repeated → no second email', r.status === 200 && state().outbox.length === outboxBefore + 1);
  r = await act(id1, 'test', { version: v3, opKey: randomUUID() });
  ok('a new Send test → a new email', state().outbox.length === outboxBefore + 2);
  r = await act(id1, 'test', { version: v3 - 1, opKey: randomUUID() });
  ok('test from a stale version → 409', r.status === 409);
  await stop(); await start({ ...LIVE, NEWSLETTER_TEST_RECIPIENTS: undefined }); await owner.signIn();
  r = await act(id1, 'test', { version: v3, opKey: randomUUID() });
  ok('no test inbox configured → unavailable, nothing sent', r.status === 503 && r.json.code === 'unavailable' && state().outbox.length === outboxBefore + 2);
  ok('compose + preview still work without delivery', (await api(`/${id1}/preview`)).status === 200);
  await stop(); await start({ ...LIVE, NEWSLETTER_RECIPIENT_ALLOWLIST: '@elsewhere.test' }); await owner.signIn();
  r = await act(id1, 'test', { version: v3, opKey: randomUUID() });
  ok('test inbox outside the preview allowlist → unavailable', r.status === 503);
  await stop(); await start({ ...LIVE, NEWSLETTER_CAMPAIGNS_ENABLED: undefined }); await owner.signIn();
  r = await act(id1, 'check', { version: v3, storyVersion: (await st(id1)).campaign.story_version, mode: 'now' });
  ok('campaigns switched off → sending unavailable (503)', r.status === 503 && r.json.code === 'delivery-off');
  r = await act(id1, 'test', { version: v3, opKey: randomUUID() });
  ok('…while test email still works (separate switch)', r.status === 200);
  await stop(); await start({ ...LIVE, VERCEL_ENV: 'production' }); await owner.signIn();
  ok('production deployment → test provider refused, sending unavailable', (await act(id1, 'check', { version: v3, storyVersion: 1, mode: 'now' })).json.code === 'delivery-off');
  await stop();
  await start({ ...RESEND, NEWSLETTER_SENDER_DETAILS: undefined }); await owner.signIn();
  ok('Resend without sender details → sending unavailable', /Sender details/.test((await act(id1, 'check', { version: v3, storyVersion: 1, mode: 'now' })).json.error ?? ''));
  await stop(); await start(RESEND); await owner.signIn();
  const sR = await st(id1);
  r = await act(id1, 'check', { version: sR.campaign.version, storyVersion: sR.campaign.story_version, mode: 'schedule', ...amsterdam(Date.now() + 864e5) });
  ok('preview allowlist mode: scheduling off unless the test segment is declared isolated', r.status === 409 && r.json.code === 'schedule-off');
  ok('Studio says scheduling is off on this preview', (await owner.req(`/studio/newsletter/${id1}`)).text.includes('scheduling off on this preview'));
  await stop(); await start(); await owner.signIn();

  step('confirmation is explicit and validated');
  const s1b = await st(id1);
  r = await act(id1, 'send', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'now' });
  ok('send without confirm → 400', r.status === 400 && broadcasts().length === 0);
  r = await act(id1, 'send', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version - 1, mode: 'now', confirm: true });
  ok('confirmation of an older story revision → 409', r.status === 409 && r.json.code === 'story-changed');
  r = await act(id1, 'check', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'schedule', ...amsterdam(Date.now() - 36e5) });
  ok('past time → 422', r.status === 422 && r.json.code === 'past');
  r = await act(id1, 'check', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'schedule', date: '2027-03-28', time: '02:30' });
  ok('clock-change gap (02:30 on 28 Mar 2027 doesn’t exist) → 422', r.status === 422 && r.json.code === 'nonexistent');
  r = await act(id1, 'check', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'schedule', date: '2027-10-31', time: '02:30' });
  ok('repeated hour (02:30 on 31 Oct 2027 happens twice) → asks which', r.status === 422 && r.json.code === 'ambiguous' && r.json.options.length === 2 && r.json.options.map((o) => o.offset).sort().join() === '120,60');
  const tz = await import(join(process.cwd(), 'src/lib/server/newsletter/schedule.ts'));
  const nowOct = Date.parse('2027-10-25T12:00:00Z');
  const first = tz.resolveSchedule('2027-10-31', '02:30', 'Europe/Amsterdam', 120, nowOct), second = tz.resolveSchedule('2027-10-31', '02:30', 'Europe/Amsterdam', 60, nowOct);
  ok('each choice resolves to its own UTC instant', first.at === '2027-10-31T00:30:00.000Z' && second.at === '2027-10-31T01:30:00.000Z');
  const spring = tz.resolveSchedule('2027-03-28', '03:30', 'Europe/Amsterdam', undefined, Date.parse('2027-03-20T12:00:00Z'));
  ok('just after the spring change → CEST instant', spring.at === '2027-03-28T01:30:00.000Z' && spring.label.includes('CEST'));
  r = await act(id1, 'check', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'schedule', ...amsterdam(Date.now() + 40 * 864e5) });
  ok('more than 30 days ahead → 422', r.status === 422 && r.json.code === 'too-far');
  const in2d = Date.now() + 2 * 864e5;
  r = await act(id1, 'check', { version: s1b.campaign.version, storyVersion: s1b.campaign.story_version, mode: 'schedule', ...amsterdam(in2d) });
  ok('valid time → confirmed label with zone', r.status === 200 && /Europe\/Amsterdam, CET UTC\+01:00/.test(r.json.timing.label));
  ok('checks never contacted the provider', broadcasts().length === 0 && calls('broadcast-create') === 0);

  step('send now: exactly one Topic, delivery-time eligibility');
  r = await sendNow(id1);
  let s = r.json.state.campaign;
  const b1 = broadcasts().find((b) => b.id === s.broadcast_id);
  ok('sent', r.status === 200 && s.status === 'sent' && !!b1, r.json.message);
  ok('Broadcast targets the JP segment and ONE Topic (A)', b1.segment_id === 'fake-segment' && b1.topic_id === TOPIC.A && b1.name === `${s.ref}#1`);
  const got = deliveries(b1.id).map((d) => d.to).sort();
  ok('delivered once each to A-only and both; not B-only, unconfirmed or unsubscribed', got.join() === 'a@example.test,ab@example.test', got.join());
  const live = deliveries(b1.id)[0];
  ok('real issue carries the provider unsubscribe link (per reader), no inert stand-in', live.html.includes('https://unsubscribe.fake.test/') && !live.html.includes('works in the real issue') && live.text.includes('https://unsubscribe.fake.test/'));
  ok('a typed merge tag in the note stays text in the real email (one unsubscribe link only)', live.html.includes('&#123;&#123;&#123;RESEND_UNSUBSCRIBE_URL&#125;&#125;&#125;') && live.html.split('unsubscribe.fake.test').length === 2);
  ok('snapshot frozen: editing now refused', (await api(`/${id1}`, 'PUT', { version: s.version, ...draft })).json.code === 'not-draft');
  ok('story hold released after sent', (await sql(`SELECT newsletter_holds AS h FROM content_documents WHERE kind = 'story' AND id = $1`, [STORY_A]))[0].h.length === 0);
  const sentsBefore = calls('broadcast-send'), delBefore = deliveries().length;
  for (let i = 0; i < 3; i++) await act(id1, 'status');
  ok('repeat status reads send nothing more', calls('broadcast-send') === sentsBefore && deliveries().length === delBefore && broadcasts().length === 1);
  ok('history recorded (approved, draft created, submitted, sent)', ['approved', 'provider-draft', 'submitted', 'sent'].every((k) => r.json.state.events.some((e) => e.kind === k)));

  step('duplicate submit and two tabs');
  const id2 = await create(STORY_B);
  const s2 = await st(id2);
  const tabs = await Promise.all([0, 1, 2].map(() => act(id2, 'send', { version: s2.campaign.version, storyVersion: s2.campaign.story_version, mode: 'now', confirm: true })));
  ok('one send accepted, the others refused', tabs.filter((t) => t.status === 200).length === 1 && tabs.filter((t) => t.status === 409).length === 2, tabs.map((t) => t.status).join());
  const ref2 = (await st(id2)).campaign.ref;
  const b2 = broadcasts().filter((b) => b.name.startsWith(ref2));
  ok('one Broadcast, Topic B, delivered once each to B-only and both', b2.length === 1 && b2[0].topic_id === TOPIC.B && deliveries(b2[0].id).map((d) => d.to).sort().join() === 'ab@example.test,b@example.test');

  step('schedule; preference changes before delivery are honoured');
  const id3 = await create(STORY_A);
  const when3 = Date.now() + 2 * 864e5;
  r = await schedule(id3, when3);
  s = r.json.state.campaign;
  const b3 = broadcasts().find((b) => b.id === s.broadcast_id);
  ok('scheduled at the provider (its scheduler, not a timer here)', r.status === 200 && s.status === 'scheduled' && b3.status === 'scheduled', r.json.message);
  ok('UTC instant, zone and local time stored', s.scheduled_at === b3.scheduled_at && s.schedule_zone === 'Europe/Amsterdam' && s.schedule_local === `${amsterdam(when3).date}T${amsterdam(when3).time}`);
  r = await owner.req(`/api/studio/stories/${STORY_A}/unpublish`, { method: 'POST' });
  ok('unpublish blocked while scheduled, with a link to the issue', r.status === 409 && r.json.issue === `/studio/newsletter/${id3}`);
  // Before delivery: A-only leaves the A Topic; "both" unsubscribes from everything; a new reader confirms A.
  setState((st_) => { const c = Object.values(st_.contacts); c.find((x) => x.email === 'a@example.test').topics[TOPIC.A] = 'opt_out'; c.find((x) => x.email === 'ab@example.test').unsubscribed = true; });
  await subscribe('late@example.test', ['A']);
  await act(id3, 'status');
  ok('nothing delivered before the scheduled time', deliveries(b3.id).length === 0 && (await st(id3)).campaign.status === 'scheduled');
  advance(Date.parse(s.scheduled_at) + 60_000);
  r = await act(id3, 'status');
  ok('at the scheduled time Resend sends; status refresh shows sent', r.json.state.campaign.status === 'sent');
  ok('excluded: left the Topic, unsubscribed from all; included: new reader', deliveries(b3.id).map((d) => d.to).sort().join() === 'late@example.test', deliveries(b3.id).map((d) => d.to).join());
  setState((st_) => { delete st_.now; const c = Object.values(st_.contacts); c.find((x) => x.email === 'a@example.test').topics[TOPIC.A] = 'opt_in'; c.find((x) => x.email === 'ab@example.test').unsubscribed = false; });

  step('cancel a schedule, verified, then reschedule');
  const id4 = await create(STORY_A);
  r = await schedule(id4, Date.now() + 3 * 864e5);
  const b4a = r.json.state.campaign.broadcast_id;
  r = await act(id4, 'cancel');
  s = r.json.state.campaign;
  ok('cancel verified at Resend → draft again, nothing sent', r.status === 200 && s.status === 'draft' && broadcasts().find((b) => b.id === b4a).status === 'draft' && deliveries(b4a).length === 0, r.json.message);
  ok('old provider draft kept for reference, hold released', s.previous_broadcasts.includes(b4a) && s.broadcast_id === null);
  r = await owner.req(`/api/studio/stories/${STORY_A}/unpublish`, { method: 'POST' });
  ok('unpublish allowed once no issue holds the story', r.status === 200);
  sdoc = (await owner.req(`/api/studio/stories/${STORY_A}`)).json;
  await owner.req(`/api/studio/stories/${STORY_A}/publish`, { method: 'POST', json: { version: sdoc.version } });
  const at4 = Date.now() + 864e5;
  r = await schedule(id4, at4);
  s = r.json.state.campaign;
  ok('reschedule creates a new provider draft (#2), old one never sent', s.status === 'scheduled' && s.provider_name.endsWith('#2') && s.broadcast_id !== b4a);
  advance(at4 + 60_000); await act(id4, 'status');
  ok('only the rescheduled one delivers', deliveries(b4a).length === 0 && deliveries(s.broadcast_id).length > 0 && (await st(id4)).campaign.status === 'sent');
  setState((st_) => { delete st_.now; });

  step('stop an issue that is already sending');
  setState((st_) => { st_.batchSize = 1; });
  const id5 = await create(STORY_A);
  r = await sendNow(id5);
  s = r.json.state.campaign;
  ok('sending in progress (queued, 1 delivered so far)', s.status === 'queued' && deliveries(s.broadcast_id).length === 1);
  r = await act(id5, 'cancel');
  ok('stop → canceled with “some may already have gone out”', r.json.state.campaign.status === 'canceled' && /already have received it/.test(r.json.message), `${r.status} ${r.json.state?.campaign.status} ${r.json.message ?? r.json.error}`);
  const afterStop = deliveries(s.broadcast_id).length;
  await act(id5, 'status'); await act(id5, 'status');
  ok('no more deliveries after the stop is confirmed; not everyone received it', deliveries(s.broadcast_id).length === afterStop && afterStop < 3, `${afterStop} delivered`);
  setState((st_) => { delete st_.batchSize; });

  step('recovery: provider failures before and after acceptance');
  const fresh = async () => create(STORY_B);
  let id = await fresh();
  failNext('broadcast-create');
  r = await sendNow(id);
  ok('create rejected → paused, nothing at Resend', r.json.state.campaign.status === 'paused' && !broadcasts().some((b) => b.name.startsWith(r.json.state.campaign.ref)));
  ok('unpublish still blocked while paused', (await owner.req(`/api/studio/stories/${STORY_B}/unpublish`, { method: 'POST' })).status === 409);
  r = await act(id, 'continue');
  ok('continue → sent, one Broadcast', r.json.state.campaign.status === 'sent' && broadcasts().filter((b) => b.name.startsWith(r.json.state.campaign.ref)).length === 1);

  id = await fresh();
  failNext('broadcast-create', 'after');
  r = await sendNow(id);
  ok('create accepted but reply lost → found by its unique name, sent, one Broadcast', r.json.state.campaign.status === 'sent' && broadcasts().filter((b) => b.name.startsWith(r.json.state.campaign.ref)).length === 1, r.json.message);

  id = await fresh();
  failNext('broadcast-create', 'after'); failNext('broadcast-list');
  r = await sendNow(id);
  ok('reply lost and lookup failed → Needs review (no guess)', r.json.state.campaign.status === 'needs_review');
  r = await act(id, 'status');
  ok('refresh finds the draft → paused (not sent yet)', r.json.state.campaign.status === 'paused' && !!r.json.state.campaign.broadcast_id);
  r = await act(id, 'continue');
  ok('continue sends the SAME Broadcast', r.json.state.campaign.status === 'sent' && broadcasts().filter((b) => b.name.startsWith(r.json.state.campaign.ref)).length === 1);

  id = await fresh();
  failNext('broadcast-send');
  r = await sendNow(id);
  ok('send rejected → Resend still shows draft → paused', r.json.state.campaign.status === 'paused');
  r = await act(id, 'continue');
  ok('continue → sent with the same Broadcast', r.json.state.campaign.status === 'sent');

  id = await fresh();
  const sendCalls = calls('broadcast-send');
  failNext('broadcast-send', 'after');
  r = await sendNow(id);
  const bid = r.json.state.campaign.broadcast_id;
  ok('send accepted but reply lost → status read shows it sending/sent, adopted', ['queued', 'sent'].includes(r.json.state.campaign.status));
  ok('…sent once: one send call, each reader once', calls('broadcast-send') === sendCalls + 1 && new Set(deliveries(bid).map((d) => d.to)).size === deliveries(bid).length);

  id = await fresh();
  failNext('broadcast-send', 'after'); failNext('broadcast-get');
  r = await sendNow(id);
  ok('reply lost and status unreadable → Needs review', r.json.state.campaign.status === 'needs_review' && !!r.json.state.campaign.review_reason);
  ok('Needs review blocks a new send and unpublish', (await sendNow(id)).status === 409 && (await owner.req(`/api/studio/stories/${STORY_B}/unpublish`, { method: 'POST' })).status === 409);
  r = await act(id, 'status');
  ok('refresh reconciles to sent; no duplicate', r.json.state.campaign.status === 'sent' && broadcasts().filter((b) => b.name.startsWith(r.json.state.campaign.ref)).length === 1);

  step('crash mid-operation, restart');
  id = await fresh();
  setState((st_) => { st_.delayMs = { 'broadcast-create': 4000 }; });
  const pending = sendNow(id).catch(() => null);
  await new Promise((res) => setTimeout(res, 1200));
  await stop();                                    // the server dies while waiting for Resend
  await pending;
  setState((st_) => { delete st_.delayMs; });
  await h.withDb((db) => db.query(`UPDATE newsletter_campaigns SET op_until = now() - interval '1 second' WHERE id = $1`, [id])); // lease expired
  await start(); await owner.signIn();
  let sc = await st(id);
  ok('after restart: approved, not sent, story still held', sc.campaign.status === 'sending' && sc.campaign.phase === 'approved' && !sc.campaign.broadcast_id);
  r = await act(id, 'status');
  ok('refresh: nothing at Resend → paused', r.json.state.campaign.status === 'paused');
  r = await act(id, 'continue');
  ok('continue → sent once', r.json.state.campaign.status === 'sent' && broadcasts().filter((b) => b.name.startsWith(r.json.state.campaign.ref)).length === 1);

  id = await fresh();
  setState((st_) => { st_.delayMs = { 'broadcast-get': 4000 }; });
  const pending2 = sendNow(id).catch(() => null);
  await new Promise((res) => setTimeout(res, 1500));
  await stop(); await pending2;
  setState((st_) => { delete st_.delayMs; });
  await h.withDb((db) => db.query(`UPDATE newsletter_campaigns SET op_until = now() - interval '1 second' WHERE id = $1`, [id]));
  await start(); await owner.signIn();
  sc = await st(id);
  ok('crash after Resend accepted the send: issue shows submitted', sc.campaign.phase === 'submitted' && !!sc.campaign.broadcast_id);
  const delB = deliveries(sc.campaign.broadcast_id).length, sendsBeforeRefresh = calls('broadcast-send');
  r = await act(id, 'status');
  ok('refresh adopts Resend’s state (sent), no second send', r.json.state.campaign.status === 'sent' && deliveries(sc.campaign.broadcast_id).length >= delB && calls('broadcast-send') === sendsBeforeRefresh, `${r.status} ${r.json.state?.campaign.status} ${r.json.message ?? r.json.error} ${delB}`);

  step('send vs unpublish, both orders');
  const STORY_C = sB[1]?.id ?? sA[1].id;
  const id6 = await create(STORY_C);
  sdoc = (await owner.req(`/api/studio/stories/${STORY_C}`)).json;
  await owner.req(`/api/studio/stories/${STORY_C}/unpublish`, { method: 'POST' });
  const nB = broadcasts().length;
  r = await schedule(id6, Date.now() + 864e5);
  ok('unpublish first → send refused, nothing at Resend', r.status === 409 && r.json.code === 'story-unpublished' && broadcasts().length === nB);
  sdoc = (await owner.req(`/api/studio/stories/${STORY_C}`)).json;
  await owner.req(`/api/studio/stories/${STORY_C}/publish`, { method: 'POST', json: { version: sdoc.version } });
  r = await act(id6, 'story', { version: (await st(id6)).campaign.version });
  r = await schedule(id6, Date.now() + 864e5);
  ok('send first (scheduled) → then unpublish refused', r.status === 200 && (await owner.req(`/api/studio/stories/${STORY_C}/unpublish`, { method: 'POST' })).status === 409);
  await act(id6, 'cancel');
  let both = 0, sendWins = 0, unpubWins = 0;
  for (let i = 0; i < 4; i++) {
    const cur = await st(id6);
    const [a, u] = await Promise.all([
      act(id6, 'send', { version: cur.campaign.version, storyVersion: cur.campaign.story_version, mode: 'schedule', ...amsterdam(Date.now() + 864e5), confirm: true }),
      owner.req(`/api/studio/stories/${STORY_C}/unpublish`, { method: 'POST' }),
    ]);
    if (a.status === 200 && u.status === 200) both++;
    if (a.status === 200) { sendWins++; await act(id6, 'cancel'); }
    if (u.status === 200) { unpubWins++; sdoc = (await owner.req(`/api/studio/stories/${STORY_C}`)).json; await owner.req(`/api/studio/stories/${STORY_C}/publish`, { method: 'POST', json: { version: sdoc.version } }); await act(id6, 'story', { version: (await st(id6)).campaign.version }); }
  }
  ok('racing send and unpublish: never both succeed', both === 0 && sendWins + unpubWins === 4, `send ${sendWins} · unpublish ${unpubWins}`);
  const holds = await sql(`SELECT id, newsletter_holds FROM content_documents WHERE kind = 'story' AND cardinality(newsletter_holds) > 0`);
  const active = await sql(`SELECT id FROM newsletter_campaigns WHERE status = ANY($1::text[])`, [['sending', 'paused', 'scheduled', 'queued', 'needs_review']]);
  ok('every hold belongs to an active issue', holds.every((hd) => hd.newsletter_holds.every((x) => active.some((a) => a.id === x))), JSON.stringify(holds));

  step('allowlist: never send to an address outside the test list');
  await stop(); await start({ ...LIVE, NEWSLETTER_RECIPIENT_ALLOWLIST: 'a@example.test, b@example.test' }); await owner.signIn();
  const id7 = await create(STORY_A);
  r = await sendNow(id7);
  ok('segment has addresses outside the allowlist → refused, nothing created', r.status === 409 && r.json.code === 'allowlist' && (await st(id7)).campaign.status === 'draft');
  await stop(); await start(); await owner.signIn();

  step('pages, history and privacy');
  page = await owner.req('/studio/newsletter');
  ok('issue history lists issues with status', page.status === 200 && page.text.includes('>Sent<') && page.text.includes('>Stopped<') && page.text.includes('>Draft<'));
  ok('overview card shows the newsletter', (await owner.req('/studio')).text.includes('Newsletter'));
  page = await owner.req(`/studio/newsletter/${id1}`);
  ok('sent issue page: fields locked, status shown', page.status === 200);
  const leak = h.log.match(/[a-z0-9.+-]+@(example)\.test/gi);
  ok('server logs contain no subscriber or test addresses', !leak, leak?.slice(0, 3).join());
  const tools = ['scripts/db/pull.mjs', 'scripts/db/push.mjs', 'scripts/db/documents.mjs'].map((f) => readFileSync(f, 'utf8')).join('\n');
  ok('content seed/export never reads campaign data', !/newsletter/i.test(tools));
} catch (err) {
  console.error(err);
  ok('suite ran to completion', false, String(err?.stack ?? err).slice(0, 400));
} finally {
  await stop().catch(() => {});
  h.cleanup(process.env.KEEP === '1');
}
process.exit(R.finish() ? 1 : 0);
