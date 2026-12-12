#!/usr/bin/env node
// Phase 5A: newsletter audience, consent and preferences — through the built app, on a DISPOSABLE database, with the
// file-backed test provider (nothing is sent; no Resend account is contacted). Covers every A2 scenario: A only, B only,
// both, expired/reused/invalid tokens, link-scanner GETs, duplicate and concurrent submissions and confirmations,
// opt-out followed by a stale retry, deliberate resubscribe, provider failure part-way through, invalid configuration,
// deployment off, allowlist, privacy of responses and logs. Eligibility uses Resend's documented rule: a contact
// receives a Topic-targeted Broadcast only if it is in the segment, not globally unsubscribed, and opted in to the Topic.
// Usage: npm run build && npm run test:5a
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { createHarness, reporter } from './harness.mjs';

const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const anon = h.client('anon');
const owner = h.client('owner');
const FAKE = join(h.dir, 'fake');
const TOPIC = { A: 'fake-topic-two-worlds', B: 'fake-topic-the-work' };
const KEY = { A: 'beyond-two-worlds', B: 'beyond-the-work' };
const SEGMENT = 'fake-segment';
const KEEPLOG = process.env.DEBUG_5A === '1';
const LIVE = { NEWSLETTER_SIGNUP_ENABLED: 'true', NEWSLETTER_PROVIDER: 'fake', NEWSLETTER_FAKE_DIR: FAKE, NEWSLETTER_SITE_URL: h.BASE };
const RESEND_OK = {
  NEWSLETTER_SIGNUP_ENABLED: 'true', NEWSLETTER_PROVIDER: 'resend', RESEND_API_KEY: 're_test_not_a_real_key_000', NEWSLETTER_FROM: 'Jolene Prins <stories@news.example.test>',
  NEWSLETTER_REPLY_TO: 'reply@example.test', RESEND_SEGMENT_ID: 'seg_000000', RESEND_TOPIC_BEYOND_TWO_WORLDS: 'topic_aaaaaa', RESEND_TOPIC_BEYOND_THE_WORK: 'topic_bbbbbb',
  NEWSLETTER_SITE_URL: 'https://preview.example.test', NEWSLETTER_RECIPIENT_ALLOWLIST: 'inbox@example.test', NEWSLETTER_FAKE_DIR: undefined,
};

// ── helpers ──
const stateFile = join(FAKE, 'state.json');
const state = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { contacts: {}, outbox: [], idempotency: {}, fail: [], calls: [] });
const setState = (fn) => { const s = state(); fn(s); mkdirSync(FAKE, { recursive: true }); writeFileSync(stateFile, JSON.stringify(s)); };
const contact = (email) => Object.values(state().contacts).find((c) => c.email === email);
const eligible = (email, k) => { const c = contact(email); return !!c && c.segments.includes(SEGMENT) && !c.unsubscribed && c.topics[TOPIC[k]] === 'opt_in'; };
const mailsTo = (email) => state().outbox.filter((m) => m.to === email);
const tokenFor = (email) => mailsTo(email).at(-1)?.text.match(/\/newsletter\/confirm\?token=([A-Za-z0-9_-]{43})/)?.[1];
const failNext = (op, mode = 'before', times = 1) => setState((s) => { s.fail.push({ op, times, mode }); });
const ehash = (email) => createHash('sha256').update(`jp-newsletter\n${email}`).digest('hex');
let ipN = 0;
const ip = () => `10.0.${Math.floor(++ipN / 250)}.${ipN % 250}`;
const sub = (email, cols, { json = true, from = ip(), consent = '2026-12-11', extra = [] } = {}) =>
  anon.req('/api/newsletter/subscribe', { method: 'POST', form: [['email', email], ...cols.map((c) => ['collection', KEY[c] ?? c]), ['consent_version', consent], ...extra],
    headers: { 'x-forwarded-for': from, ...(json ? { accept: 'application/json' } : {}) } });
const confirmPost = (token, json = true) => anon.req('/api/newsletter/confirm', { method: 'POST', form: { token }, headers: json ? { accept: 'application/json' } : {} });
const page = (token) => anon.req(`/newsletter/confirm?token=${encodeURIComponent(token)}`);
// PGlite is single-process: the test stops the server around every direct database read or write.
let running = false, lastEnv = {};
const start = async (env = {}) => { lastEnv = env; await h.start(env); running = true; };
const stop = async () => { await h.stop(); running = false; };
const sql = async (text, params) => {
  const was = running; if (was) await stop();
  try { return await h.withDb((db) => db.query(text, params)); } finally { if (was) await start(lastEnv); }
};
const setSwitch = (on, field = 'published') => sql(`UPDATE content_documents SET ${field} = jsonb_set(${field}, '{footer,newsletterEnabled}', $1::jsonb) WHERE kind = 'settings'`, [JSON.stringify(on)]);
const formIn = (html) => /<form class="nl-form"[^>]*data-mode="live"/.test(html);
// Subscribe + confirm in one go.
async function join_(email, cols) { const s = await sub(email, cols); const t = tokenFor(email); const c = t ? await confirmPost(t) : undefined; return { s, t, c }; }

try {
  await h.seed();

  // ── deployment off and invalid configuration ──
  step('deployment off (no settings)');
  await start();
  let home = await anon.req('/');
  ok('footer keeps the public heading', home.text.includes('New stories, straight to your inbox.'));
  ok('no sign-up form', !home.text.includes('class="nl-form"'));
  let r = await sub('off@example.test', ['A']);
  ok('sign-up refused on the server (off, 503)', r.status === 503 && r.json?.code === 'off');
  ok('nothing stored', (await sql(`SELECT count(*)::int AS n FROM newsletter_requests`))[0].n === 0);
  await stop();

  step('deployment ready but published footer switch off');
  await start(LIVE);
  home = await anon.req('/');
  ok('no form while the published switch is off (seeded false)', !home.text.includes('class="nl-form"'));
  r = await sub('off@example.test', ['A']);
  ok('server refuses (off)', r.status === 503 && r.json?.code === 'off' && mailsTo('off@example.test').length === 0);
  await stop();

  await setSwitch(true);
  const invalid = [
    ['provider unknown', { ...LIVE, NEWSLETTER_PROVIDER: 'mailchimp' }],
    ['test provider on a production deployment', { ...LIVE, VERCEL_ENV: 'production' }],
    ['Resend without API key', { ...RESEND_OK, RESEND_API_KEY: undefined }],
    ['Resend with a malformed From', { ...RESEND_OK, NEWSLETTER_FROM: 'not an address' }],
    ['Resend without Reply-To', { ...RESEND_OK, NEWSLETTER_REPLY_TO: undefined }],
    ['Resend without segment', { ...RESEND_OK, RESEND_SEGMENT_ID: undefined }],
    ['Resend with the same Topic twice', { ...RESEND_OK, RESEND_TOPIC_BEYOND_THE_WORK: 'topic_aaaaaa' }],
    ['Resend with http site URL', { ...RESEND_OK, NEWSLETTER_SITE_URL: 'http://preview.example.test' }],
    ['Resend site URL with a path', { ...RESEND_OK, NEWSLETTER_SITE_URL: 'https://preview.example.test/blog' }],
    ['Resend without allowlist (sending to everyone needs Phase 6)', { ...RESEND_OK, NEWSLETTER_RECIPIENT_ALLOWLIST: undefined }],
    ['allowlist with a bad entry', { ...LIVE, NEWSLETTER_RECIPIENT_ALLOWLIST: 'inbox@example.test, not-an-address' }],
  ];
  for (const [name, env] of invalid) {
    step(`invalid configuration: ${name}`);
    await start(env);
    home = await anon.req('/');
    ok('form hidden', !home.text.includes('class="nl-form"') && home.text.includes('New stories, straight to your inbox.'));
    r = await sub('cfg@example.test', ['A']);
    ok('sign-up refused (off)', r.status === 503 && r.json?.code === 'off');
    await stop();
  }

  step('valid Resend configuration (no network call made)');
  await start(RESEND_OK);
  home = await anon.req('/');
  ok('form shown when Resend settings are complete', formIn(home.text));
  ok('no key, IDs or addresses in public HTML', !/re_test_not_a_real_key|seg_000000|topic_aaaaaa|reply@example\.test|stories@news|inbox@example/.test(home.text));
  await owner.signIn();
  let ed = await owner.req('/studio/site/settings');
  ok('Studio shows sending status: set up (Resend)', ed.status === 200 && ed.text.includes('Newsletter sending on this site: set up (Resend)'));
  ok('Studio form has the footer switch and privacy link fields', ed.text.includes('Show the newsletter sign-up form') && ed.text.includes('Privacy notice link (optional)') && !ed.text.includes('(phase 4)'));
  await stop();

  // ── live with the test provider ──
  step('public form');
  await start(LIVE);
  await owner.signIn();
  ed = await owner.req('/studio/site/settings');
  ok('Studio status: set up (test mail)', ed.text.includes('set up (test mail'));
  for (const p of ['/', '/blog', '/coaching', '/contact', '/my-story', '/media', '/blog/eavesdropping']) {
    const res = await anon.req(p);
    ok(`form on ${p}`, res.status === 200 && formIn(res.text));
  }
  home = await anon.req('/');
  const form = home.text.match(/<form class="nl-form"[\s\S]*?<\/form>/)[0];
  ok('both collections offered with current labels', form.includes('value="beyond-two-worlds"') && form.includes('Beyond Two Worlds') && form.includes('value="beyond-the-work"') && form.includes('Beyond the Work'));
  ok('no choice checked by default', !/type="checkbox"[^>]*checked/.test(form));
  ok('email field labelled, autocomplete, required', /<label class="nl-form__label" for="nl-email"[^>]*>Email address<\/label>/.test(form) && /id="nl-email"[^>]*autocomplete="email"[^>]*required/.test(form));
  ok('choices grouped in a fieldset with a legend', /<fieldset[\s\S]*<legend[^>]*>Choose which stories you’d like<\/legend>/.test(form));
  ok('explains confirmation, choices and unsubscribe', form.includes('We’ll send a link to confirm') && form.includes('unsubscribe'));
  ok('consent version posted with the form', /name="consent_version" value="2026-12-11"/.test(form));
  ok('posts to the server (works without JavaScript)', form.includes('method="post" action="/api/newsletter/subscribe"'));
  ok('status region announced politely', /role="status" aria-live="polite"/.test(form));
  ok('no privacy link until one is published', !form.includes('Privacy notice'));
  // Footer switch and privacy link through the Studio, as Jolene would.
  const settingsApi = '/api/studio/docs/settings/settings';
  const saveSettings = async (footer) => { const d = (await owner.req(settingsApi)).json.doc; return owner.req(settingsApi, { method: 'PUT', json: { version: d.version, data: { ...d.draft, footer: { ...d.draft.footer, ...footer } } } }); };
  const publishSettings = async () => owner.req(`${settingsApi}/publish`, { method: 'POST', json: { version: (await owner.req(settingsApi)).json.doc.version } });
  r = await saveSettings({ newsletterPrivacyHref: 'javascript:alert(1)' });
  ok('Studio flags an unsafe privacy link', r.status === 200 && !!r.json.issues?.['footer.newsletterPrivacyHref']);
  r = await publishSettings();
  ok('…and refuses to publish it', r.status === 422 && !(await anon.req('/')).text.includes('javascript:alert'));
  r = await saveSettings({ newsletterPrivacyHref: '/privacy', newsletterEnabled: true });
  if (KEEPLOG) console.log('save /privacy', r.status, JSON.stringify(r.json?.issues), JSON.stringify(r.json?.doc?.draft?.footer));
  r = await publishSettings();
  if (KEEPLOG) console.log('publish', r.status, r.text.slice(0, 300), (await anon.req('/')).text.match(/nl-form__note[\s\S]{0,400}/)?.[0]);
  ok('privacy link published from the Studio is shown', r.status === 200 && /<a href="\/privacy"[^>]*>Privacy notice<\/a>/.test((await anon.req('/')).text));
  await saveSettings({ newsletterPrivacyHref: '', newsletterEnabled: false });
  r = await publishSettings();
  ok('switch off published from the Studio → form gone, heading kept', r.status === 200 && !(await anon.req('/')).text.includes('class="nl-form"') && (await anon.req('/')).text.includes('New stories, straight to your inbox.'));
  await saveSettings({ newsletterEnabled: true });
  r = await publishSettings();
  ok('switch on published from the Studio → form back, no privacy link', r.status === 200 && formIn((await anon.req('/')).text) && !(await anon.req('/')).text.includes('Privacy notice'));

  step('validation');
  r = await sub('nochoice@example.test', []);
  ok('no collection → invalid', r.status === 400 && r.json.code === 'invalid');
  r = await sub('not-an-email', ['A']);
  ok('bad address → invalid', r.status === 400 && r.json.code === 'invalid');
  r = await sub('x@example.test', ['beyond-everything']);
  ok('unknown collection → invalid', r.status === 400);
  r = await sub('x@example.test', ['A'], { consent: '1999-01-01' });
  ok('unknown consent version → invalid', r.status === 400);
  r = await sub('bot@example.test', ['A'], { extra: [['website', 'http://spam.example']] });
  ok('honeypot → same generic reply, nothing sent or stored', r.status === 202 && r.json.code === 'check-email' && mailsTo('bot@example.test').length === 0
    && (await sql(`SELECT count(*)::int AS n FROM newsletter_requests WHERE email = 'bot@example.test'`))[0].n === 0);
  r = await anon.req('/api/newsletter/subscribe', { method: 'POST', origin: false, headers: { accept: 'application/json' }, form: { email: 'x@example.test', collection: KEY.A, consent_version: '2026-12-11' } });
  ok('cross-site post refused', r.status === 403 && mailsTo('x@example.test').length === 0);

  step('A only');
  r = await sub('a@example.test', ['A']);
  ok('generic reply: check your inbox (202)', r.status === 202 && r.json.code === 'check-email' && !r.text.includes('a@example.test'));
  const mail = mailsTo('a@example.test')[0];
  ok('one confirmation email sent', mailsTo('a@example.test').length === 1);
  ok('From and Reply-To from settings', mail?.from === 'Jolene Prins <stories@example.test>' && mail?.replyTo === 'reply@example.test');
  ok('email names the collection, has HTML and text, link on the trusted site URL', mail?.text.includes('Beyond Two Worlds') && mail?.html.includes('Open the confirmation page') && mail?.text.includes(`${h.BASE}/newsletter/confirm?token=`));
  ok('confirmation sent with an idempotency key', Object.keys(state().idempotency).some((k) => /^jp-nl-confirm-[0-9a-f-]{36}$/.test(k)));
  let tok = tokenFor('a@example.test');
  const [row] = await sql(`SELECT * FROM newsletter_requests WHERE email = 'a@example.test'`);
  ok('stored: collections, consent version, timestamps, expiry 48 h', row.collections.join() === KEY.A && row.consent_version === '2026-12-11' && row.status === 'pending' && row.confirmed_at === null
    && Math.abs(new Date(row.expires_at) - new Date(row.requested_at) - 48 * 3600e3) < 5000);
  ok('token stored only as a digest', row.token_hash === createHash('sha256').update(tok).digest('hex') && !JSON.stringify(row).includes(tok));

  step('link scanner GETs never subscribe');
  for (let i = 0; i < 3; i++) await page(tok);
  await anon.req(`/newsletter/confirm?token=${tok}`, { method: 'HEAD' }).catch(() => {});
  ok('no contact created by fetching the link', !contact('a@example.test'));
  ok('request still pending', (await sql(`SELECT status FROM newsletter_requests WHERE email = 'a@example.test'`))[0].status === 'pending');
  let pg = await page(tok);
  ok('page asks for an explicit confirmation', pg.status === 200 && pg.text.includes('Confirm your subscription') && pg.text.includes('Beyond Two Worlds') && /<form method="post" action="\/api\/newsletter\/confirm"/.test(pg.text));
  ok('page private: no-store, noindex, referrer never sent to other sites', /no-store/.test(pg.headers.get('cache-control')) && /noindex/.test(pg.headers.get('x-robots-tag')) && pg.headers.get('referrer-policy') === 'same-origin' && pg.text.includes('name="referrer" content="same-origin"'));
  ok('page loads nothing from other sites; canonical has no token', !/src="(https?:)?\/\//.test(pg.text) && !/<link[^>]+rel="(stylesheet|preload|preconnect|prefetch)"[^>]+href="(https?:)?\/\//.test(pg.text) && !/rel="canonical"[^>]*token/.test(pg.text));
  ok('page shows no address', !pg.text.includes('a@example.test'));

  step('confirm A');
  r = await confirmPost(tok);
  ok('confirmed', r.status === 200 && r.json.code === 'confirmed');
  ok('eligible for A, not for B', eligible('a@example.test', 'A') && !eligible('a@example.test', 'B'));
  ok('B explicitly opted out for a new contact (no default reliance)', contact('a@example.test').topics[TOPIC.B] === 'opt_out');
  const [done] = await sql(`SELECT status, confirmed_at, completed_at, provider_contact FROM newsletter_requests WHERE email = 'a@example.test'`);
  ok('consent recorded (confirmed_at) and completion recorded', done.status === 'complete' && done.confirmed_at && done.completed_at && done.provider_contact === contact('a@example.test').id);
  r = await confirmPost(tok);
  ok('reused token → already used (409), nothing changes', r.status === 409 && r.json.code === 'used' && eligible('a@example.test', 'A'));
  pg = await page(tok);
  ok('reused link page says already used', pg.text.includes('This link has already been used'));

  step('B only and both');
  await join_('b@example.test', ['B']);
  ok('B only → B, not A', eligible('b@example.test', 'B') && !eligible('b@example.test', 'A'));
  await join_('ab@example.test', ['A', 'B']);
  ok('both → A and B', eligible('ab@example.test', 'A') && eligible('ab@example.test', 'B'));
  ok('confirmation email names both', mailsTo('ab@example.test')[0].text.includes('Beyond Two Worlds and Beyond the Work'));

  step('a new contact with no explicit choice receives neither Topic (Topic defaults are opt-out)');
  setState((s) => { s.contacts.nochoice = { id: 'nochoice', email: 'nochoice@example.test', unsubscribed: false, segments: [SEGMENT], topics: {} }; });
  ok('not eligible for A or B', !eligible('nochoice@example.test', 'A') && !eligible('nochoice@example.test', 'B'));

  step('non-JavaScript flow');
  r = await sub('nojs@example.test', ['B'], { json: false });
  ok('form post → 303 to the status page, no address in the URL', r.status === 303 && r.location === '/newsletter/status?s=check-email');
  let st = await anon.req(r.location);
  ok('status page: check your inbox, private', st.status === 200 && st.text.includes('Check your inbox') && /no-store/.test(st.headers.get('cache-control')));
  r = await confirmPost(tokenFor('nojs@example.test'), false);
  ok('confirm → 303 /newsletter/status?s=confirmed (token not in URL)', r.status === 303 && r.location === '/newsletter/status?s=confirmed');
  ok('status page: subscribed', (await anon.req(r.location)).text.includes('You’re subscribed'));
  ok('unknown status code falls back safely', (await anon.req('/newsletter/status?s=<script>')).text.includes('This link isn’t valid'));

  step('expired and invalid tokens');
  await sub('late@example.test', ['A']);
  tok = tokenFor('late@example.test');
  await sql(`UPDATE newsletter_requests SET expires_at = now() - interval '1 minute' WHERE email = 'late@example.test'`);
  ok('expired link page', (await page(tok)).text.includes('This link has expired'));
  r = await confirmPost(tok);
  ok('expired → 410, nothing at the provider', r.status === 410 && r.json.code === 'expired' && !contact('late@example.test'));
  ok('garbage token page → not valid', (await page('abc')).text.includes('This link isn’t valid'));
  r = await confirmPost(randomBytes(32).toString('base64url'));
  ok('unknown token → 404 link-invalid', r.status === 404 && r.json.code === 'link-invalid');

  step('duplicate and concurrent submissions');
  await sub('dup@example.test', ['A']); await sub('dup@example.test', ['A']);
  ok('same request twice → one email', mailsTo('dup@example.test').length === 1);
  const burst = await Promise.all(Array.from({ length: 6 }, () => sub('burst@example.test', ['B'])));
  ok('6 concurrent identical submissions → all generic 202', burst.every((x) => x.status === 202 && x.json.code === 'check-email'));
  ok('…and exactly one email', mailsTo('burst@example.test').length === 1);
  await sql(`INSERT INTO newsletter_rate_events (key) VALUES ($1), ($1), ($1)`, [`mail:${ehash('capped@example.test')}`]);
  r = await sub('capped@example.test', ['A']);
  ok('per-address daily cap → same generic reply, no email', r.status === 202 && r.json.code === 'check-email' && mailsTo('capped@example.test').length === 0);
  const sameIp = ip();
  const fromOne = [];
  for (let i = 0; i < 6; i++) fromOne.push(await sub(`ip${i}@example.test`, ['A'], { from: sameIp }));
  ok('per-connection limit: 6th within 10 min → 429 limited', fromOne.slice(0, 5).every((x) => x.status === 202) && fromOne[5].status === 429 && fromOne[5].json.code === 'limited');

  step('concurrent confirmations (two tabs, double clicks)');
  await sub('tabs@example.test', ['A']);
  tok = tokenFor('tabs@example.test');
  setState((s) => { s.delayMs = { snapshot: 300 }; });
  const clicks = await Promise.all(Array.from({ length: 4 }, () => confirmPost(tok)));
  setState((s) => { delete s.delayMs; });
  const codes = clicks.map((x) => x.json.code);
  ok('exactly one confirmation applied', codes.filter((c) => c === 'confirmed').length === 1 && codes.every((c) => ['confirmed', 'busy', 'used'].includes(c)), codes.join());
  ok('contact created once', state().calls.filter((c) => c === 'contact-create').length === Object.keys(state().contacts).length - 1 /* nochoice was injected */ && eligible('tabs@example.test', 'A'));

  step('duplicate requests never reset existing choices');
  await join_('ab@example.test', ['A']);
  ok('subscriber to A+B confirms A again → still A and B', eligible('ab@example.test', 'A') && eligible('ab@example.test', 'B'));
  await join_('a@example.test', ['B']);
  ok('subscriber to A adds B → A and B (additive)', eligible('a@example.test', 'A') && eligible('a@example.test', 'B'));

  step('provider failure before contact setup completes');
  await sub('fail1@example.test', ['A']);
  tok = tokenFor('fail1@example.test');
  failNext('segment-add');
  r = await confirmPost(tok);
  ok('failure → retry state (502), consent recorded', r.status === 502 && r.json.code === 'retry');
  ok('half-configured contact is NOT eligible (still globally unsubscribed)', contact('fail1@example.test')?.unsubscribed === true && !eligible('fail1@example.test', 'A'));
  const [f1] = await sql(`SELECT status, confirmed_at, last_error FROM newsletter_requests WHERE email = 'fail1@example.test'`);
  ok('stored as recoverable failure with a code only', f1.status === 'failed' && f1.confirmed_at && f1.last_error === 'segment-add:500:fake_failure');
  pg = await page(tok);
  ok('link page offers to finish', pg.text.includes('Finish your subscription') && pg.text.includes('Try again'));
  await stop(); await start(LIVE);
  r = await confirmPost(tok);
  ok('retry after a server restart → confirmed', r.json.code === 'confirmed' && eligible('fail1@example.test', 'A'));
  ok('no second contact created', Object.values(state().contacts).filter((c) => c.email === 'fail1@example.test').length === 1);

  await sub('fail2@example.test', ['B']);
  tok = tokenFor('fail2@example.test');
  failNext('contact-create', 'after');
  r = await confirmPost(tok);
  ok('contact created but reply lost (timeout) → retry state', r.json.code === 'retry' && contact('fail2@example.test') && !eligible('fail2@example.test', 'B'));
  r = await confirmPost(tok);
  ok('retry reuses that contact → confirmed', r.json.code === 'confirmed' && eligible('fail2@example.test', 'B') && Object.values(state().contacts).filter((c) => c.email === 'fail2@example.test').length === 1);

  await sub('fail3@example.test', ['A']);
  tok = tokenFor('fail3@example.test');
  failNext('contact-update', 'after');
  r = await confirmPost(tok);
  ok('last step applied but reply lost → retry state', r.json.code === 'retry');
  r = await confirmPost(tok);
  ok('retry completes without side effects', r.json.code === 'confirmed' && eligible('fail3@example.test', 'A'));

  step('opt-out followed by a stale retry');
  await join_('opt@example.test', ['A']);
  await sub('opt@example.test', ['B']);
  tok = tokenFor('opt@example.test');
  failNext('topics-update');
  r = await confirmPost(tok);
  ok('adding B failed → retry state', r.json.code === 'retry');
  setState((s) => { Object.values(s.contacts).find((c) => c.email === 'opt@example.test').unsubscribed = true; }); // reader unsubscribes from all
  r = await confirmPost(tok);
  ok('stale retry refused (409 stale)', r.status === 409 && r.json.code === 'stale');
  ok('opt-out kept: not eligible for A or B', contact('opt@example.test').unsubscribed === true && !eligible('opt@example.test', 'A') && contact('opt@example.test').topics[TOPIC.B] !== 'opt_in');
  ok('link page now says sign up again', (await page(tok)).text.includes('Please sign up again'));

  await join_('topic@example.test', ['A']);
  await sub('topic@example.test', ['A', 'B']);
  tok = tokenFor('topic@example.test');
  failNext('topics-update');
  await confirmPost(tok);
  setState((s) => { Object.values(s.contacts).find((c) => c.email === 'topic@example.test').topics[TOPIC.A] = 'opt_out'; }); // reader leaves A only
  r = await confirmPost(tok);
  ok('Topic opt-out since the request is kept; the new choice (B) still applied', r.json.code === 'confirmed' && !eligible('topic@example.test', 'A') && eligible('topic@example.test', 'B'));

  step('deliberate resubscribe (fresh confirmed request)');
  await join_('back@example.test', ['A', 'B']);
  setState((s) => { Object.values(s.contacts).find((c) => c.email === 'back@example.test').unsubscribed = true; });
  ok('unsubscribed from all → not eligible', !eligible('back@example.test', 'A') && !eligible('back@example.test', 'B'));
  r = (await join_('back@example.test', ['B'])).c;
  ok('new confirmed request for B → B only (old A not revived)', r.json.code === 'confirmed' && eligible('back@example.test', 'B') && !eligible('back@example.test', 'A'));
  await join_('topicback@example.test', ['A']);
  setState((s) => { Object.values(s.contacts).find((c) => c.email === 'topicback@example.test').topics[TOPIC.A] = 'opt_out'; });
  await join_('topicback@example.test', ['A']);
  ok('Topic opt-out lifted only by a new confirmed request', eligible('topicback@example.test', 'A'));

  step('requests that become stale during retries');
  await sub('older@example.test', ['A']);
  const t1 = tokenFor('older@example.test');
  failNext('topics-update');
  await confirmPost(t1);
  await join_('older@example.test', ['B']);
  r = await confirmPost(t1);
  ok('older failed request superseded by a newer completed one → stale', r.json.code === 'stale' && eligible('older@example.test', 'B') && !eligible('older@example.test', 'A'));
  await sub('window@example.test', ['A']);
  tok = tokenFor('window@example.test');
  failNext('topics-update');
  await confirmPost(tok);
  await sql(`UPDATE newsletter_requests SET confirmed_at = now() - interval '25 hours' WHERE email = 'window@example.test'`);
  r = await confirmPost(tok);
  ok('retry after 24 h → stale, contact stays ineligible', r.json.code === 'stale' && !eligible('window@example.test', 'A'));

  step('provider failure sending the confirmation');
  failNext('send');
  r = await sub('nosend@example.test', ['A']);
  ok('send failure → 503 send-failed (no address in reply)', r.status === 503 && r.json.code === 'send-failed' && !r.text.includes('nosend@'));
  ok('request closed', (await sql(`SELECT status, mail_status FROM newsletter_requests WHERE email = 'nosend@example.test'`))[0]?.mail_status === 'failed');
  await new Promise((res) => setTimeout(res, 50));
  r = await sub('nosend@example.test', ['A']);
  ok('trying again works', r.status === 202 && mailsTo('nosend@example.test').length === 1);

  step('deployment switched off between request and confirmation');
  await sub('pause@example.test', ['A']);
  tok = tokenFor('pause@example.test');
  await stop(); await start({ ...LIVE, NEWSLETTER_SIGNUP_ENABLED: 'false' });
  r = await confirmPost(tok);
  ok('confirm → unavailable (503), link kept', r.status === 503 && r.json.code === 'unavailable' && !contact('pause@example.test'));
  ok('no form while off', !formIn((await anon.req('/')).text));
  await stop(); await start(LIVE);
  r = await confirmPost(tok);
  ok('back on → same link confirms', r.json.code === 'confirmed' && eligible('pause@example.test', 'A'));
  await stop();

  step('preview recipient allowlist');
  await start({ ...LIVE, NEWSLETTER_RECIPIENT_ALLOWLIST: 'inbox@allowed.test, @team.test' });
  r = await sub('stranger@example.test', ['A']);
  ok('address outside the allowlist → same generic reply, nothing sent or stored', r.status === 202 && r.json.code === 'check-email' && mailsTo('stranger@example.test').length === 0
    && (await sql(`SELECT count(*)::int AS n FROM newsletter_requests WHERE email = 'stranger@example.test'`))[0].n === 0);
  await sub('inbox@allowed.test', ['A']); await sub('anyone@team.test', ['B']);
  ok('allowlisted address and domain → email sent', mailsTo('inbox@allowed.test').length === 1 && mailsTo('anyone@team.test').length === 1);
  await stop();

  step('Studio preview shows a disabled form');
  await start(LIVE);
  await owner.signIn();
  await setSwitch(false); await setSwitch(true, 'draft');
  pg = await owner.req('/studio/preview/settings/settings');
  ok('preview renders the form disabled', pg.status === 200 && /data-mode="preview"/.test(pg.text) && /<fieldset[^>]*disabled/.test(pg.text) && /type="email"[^>]*disabled/.test(pg.text) && /type="submit" disabled/.test(pg.text));
  ok('preview explains it is switched off there', /<strong[^>]*>Preview:<\/strong> sign-up is switched off here\./.test(pg.text));
  ok('public site unaffected by the draft switch', !(await anon.req('/')).text.includes('class="nl-form"'));
  await stop();
  await start();
  await owner.signIn();
  pg = await owner.req('/studio/preview/settings/settings');
  ok('preview with no deployment settings says the live site won’t show it yet', /data-mode="preview"/.test(pg.text) && pg.text.includes('no newsletter settings yet'));
  ok('Studio status: not set up yet', (await owner.req('/studio/site/settings')).text.includes('Newsletter sending on this site: not set up yet'));
  await stop();

  step('privacy and isolation');
  const leak = h.log.match(/[a-z0-9.+-]+@(example|allowed|team)\.test/gi);
  ok('server logs contain no addresses or tokens', !leak && !/token=[A-Za-z0-9_-]{43}/.test(h.log), leak?.slice(0, 3).join());
  const pull = readFileSync('scripts/db/pull.mjs', 'utf8') + readFileSync('scripts/db/push.mjs', 'utf8') + readFileSync('scripts/db/documents.mjs', 'utf8');
  ok('content seed/export tools never touch newsletter tables', !/newsletter/i.test(pull));
  const cfgText = readFileSync('astro.config.mjs', 'utf8');
  ok('newsletter pages excluded from Vercel ISR', cfgText.includes('/^\\/newsletter(\\/|$)/'));
  const client = (await import('node:fs')).readdirSync('dist/client/_astro').filter((f) => f.endsWith('.js')).map((f) => readFileSync(join('dist/client/_astro', f), 'utf8')).join('\n');
  ok('client bundle has no provider settings', !/RESEND_|re_test|NEWSLETTER_|api\.resend\.com/.test(client));
} catch (err) {
  console.error(err);
  ok('suite ran to completion', false, String(err?.stack ?? err));
} finally {
  await stop().catch(() => {});
  h.cleanup(process.env.KEEP === '1');
}
process.exit(R.finish() ? 1 : 0);
