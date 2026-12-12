#!/usr/bin/env node
// Phase 5B owner walkthrough in Chrome: new issue → edit → save → preview (email, plain text, phone width) → test email
// → confirm and send / schedule → cancel, at desktop 1440 px and phone 390 px, with the test provider (nothing sent).
// Screenshots go to SHOTS_DIR (default: a temp folder). Usage: npm run build && npm run test:5b:browser
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHarness, reporter } from './harness.mjs';

const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.log('SKIP: no Chrome, Brave or Chromium found (set CHROME_PATH) — browser checks not run.'); process.exit(0); }
const SHOTS = process.env.SHOTS_DIR || mkdtempSync(join(tmpdir(), 'jp-5b-shots-'));
mkdirSync(SHOTS, { recursive: true });
console.log(`browser: ${CHROME}\nscreenshots: ${SHOTS}`);

const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const FAKE = join(h.dir, 'fake');
const LIVE = { NEWSLETTER_SIGNUP_ENABLED: 'true', NEWSLETTER_PROVIDER: 'fake', NEWSLETTER_FAKE_DIR: FAKE, NEWSLETTER_SITE_URL: h.BASE, NEWSLETTER_CAMPAIGNS_ENABLED: 'true', NEWSLETTER_TEST_RECIPIENTS: 'owner-test@example.test' };
const state = () => (existsSync(join(FAKE, 'state.json')) ? JSON.parse(readFileSync(join(FAKE, 'state.json'), 'utf8')) : { outbox: [], contacts: {} });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];
const anon = h.client('anon'), owner = h.client('owner');
const amsterdam = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };

try {
  await h.seed();
  const [story] = await h.withDb((db) => db.query(`SELECT id, published->>'title' AS t FROM content_documents WHERE kind = 'story' AND published->>'collection' = 'beyond-two-worlds' ORDER BY id LIMIT 1`));
  await h.withDb((db) => db.query(`UPDATE content_documents SET published = jsonb_set(published, '{footer,newsletterEnabled}', 'true'), draft = jsonb_set(draft, '{footer,newsletterEnabled}', 'true') WHERE kind = 'settings'`));
  await h.start(LIVE);
  // Two confirmed readers of Beyond Two Worlds.
  for (const [i, email] of ['reader1@example.test', 'reader2@example.test'].entries()) {
    await anon.req('/api/newsletter/subscribe', { method: 'POST', headers: { accept: 'application/json', 'x-forwarded-for': `10.7.0.${i + 1}` }, form: [['email', email], ['collection', 'beyond-two-worlds'], ['consent_version', '2026-12-11']] });
    const tok = state().outbox.filter((m) => m.to === email).at(-1).text.match(/token=([A-Za-z0-9_-]{43})/)[1];
    await anon.req('/api/newsletter/confirm', { method: 'POST', headers: { accept: 'application/json' }, form: { token: tok } });
  }
  await owner.signIn();
  const [name, value] = owner.cookie.split('=');

  for (const [label, viewport, mode] of [['desktop 1440', { width: 1440, height: 900 }, 'now'], ['phone 390', { width: 390, height: 844 }, 'schedule']]) {
    const tag = label.split(' ')[0];
    step(`owner walkthrough · ${label}`);
    const ctx = await browser.newContext({ viewport, ...(tag === 'phone' ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addCookies([{ name, value, url: h.BASE }]);
    const page = await ctx.newPage();
    // The email preview's photo points at the configured live site (an absolute https URL, as in the real email). A test
    // machine without internet can't load it; that network failure is not a page error.
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
    page.on('dialog', (d) => d.accept());

    await page.goto(`${h.BASE}/studio/stories/${story.id}`, { waitUntil: 'networkidle' });
    const link = page.locator('a', { hasText: 'Prepare a newsletter about this story' });
    ok('story editor links to the composer', await link.count() === 1);
    await link.click();
    await page.waitForURL(/\/studio\/newsletter\/new\?story=/);
    ok('story preselected', (await page.locator('#story').inputValue()) === story.id);
    await Promise.all([page.waitForURL(/\/studio\/newsletter\/[0-9a-f-]{36}\?created/), page.getByRole('button', { name: 'Create issue' }).click()]);
    await page.waitForLoadState('networkidle');
    ok('composer opens with “created” message', (await page.locator('#message').textContent()).includes('Nothing is sent until you confirm'));
    ok('subject prefilled with the story title', (await page.locator('#f-subject').inputValue()) === story.t);
    ok('audience defaults to the story’s collection', await page.locator('input[name=collection][value=beyond-two-worlds]').isChecked());
    ok('simulated mail clearly shown', (await page.locator('#nl-setup').textContent()).includes('Test mail on this computer'));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok('no horizontal scrolling', overflow <= 1, `${overflow}px`);

    // Edit and save by keyboard.
    await page.locator('#f-intro').fill('A short note for readers.\n\nSecond paragraph.');
    ok('unsaved changes shown', (await page.locator('#save-state').textContent()) === 'Unsaved changes');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
    await page.waitForFunction(() => document.querySelector('#save-state')?.textContent?.startsWith('Saved'));
    ok('saved (Ctrl/⌘+S)', true);
    await page.waitForFunction(() => document.querySelector('#pv-frame')?.srcdoc.includes('A short note for readers.'));
    const frame = page.frameLocator('#pv-frame');
    ok('preview shows the note and “Read the story”', await frame.getByText('A short note for readers.').count() === 1 && await frame.getByText('Read the story').count() === 1);
    ok('preview frame is sandboxed (no scripts)', (await page.locator('#pv-frame').getAttribute('sandbox')) === '');
    await page.getByRole('button', { name: 'Phone' }).click();
    await page.waitForTimeout(400); // width transition
    const fw = await page.locator('#pv-frame').evaluate((f) => f.getBoundingClientRect().width);
    ok('phone-width preview ≤ 375 px', fw <= 375.5, `${Math.round(fw)}px`);
    await page.locator('#frame-wrap').screenshot({ path: join(SHOTS, `preview-phone-from-${tag}.png`) });
    await page.getByRole('button', { name: 'Plain text' }).click();
    ok('plain text view', (await page.locator('#pv-text').textContent()).includes('Read the story: https://joleneprins.com/blog/'));
    await page.getByRole('button', { name: 'Email' }).click();
    await page.screenshot({ path: join(SHOTS, `composer-${tag}.png`), fullPage: false });

    // Test email.
    const before = state().outbox.length;
    await page.getByRole('button', { name: 'Send test' }).click();
    await page.waitForFunction(() => /simulated|accepted/.test(document.querySelector('#test-result')?.textContent ?? ''));
    ok('test result says simulated', (await page.locator('#test-result').textContent()).includes('simulated'));
    ok('one test email in the outbox, to the test inbox', state().outbox.length === before + 1 && state().outbox.at(-1).to === 'owner-test@example.test' && state().outbox.at(-1).subject.startsWith('[Test]'));

    // Review and send / schedule.
    if (mode === 'schedule') {
      await page.locator('input[name=mode][value=schedule]').check();
      const t = amsterdam(Date.now() + 2 * 864e5);
      await page.locator('#f-date').fill(t.date); await page.locator('#f-time').fill('09:30');
    }
    await page.getByRole('button', { name: mode === 'schedule' ? 'Review and schedule…' : 'Review and send…' }).click();
    const dialog = page.locator('#confirm');
    await dialog.waitFor({ state: 'visible' });
    const summary = await page.locator('#confirm-list').textContent();
    ok('confirmation shows subject, story, audience and time', summary.includes(story.t) && summary.includes('Readers who chose Beyond Two Worlds') && (mode === 'now' ? summary.includes('Now') : /Europe\/Amsterdam, CE(S)?T/.test(summary)), summary.slice(0, 200));
    ok('confirm button enabled and fully visible', !(await page.locator('#confirm-ok').isDisabled()) && (await page.locator('#confirm-ok').evaluate((b) => getComputedStyle(b).opacity)) === '1');
    ok('focus starts on “Go back” (safe default)', await page.evaluate(() => document.activeElement?.id === 'confirm-cancel'));
    const box = await dialog.boundingBox();
    ok('dialog fits the screen', box.width <= viewport.width && box.x >= 0);
    await page.waitForTimeout(300); // let button transitions settle for the screenshot
    await page.screenshot({ path: join(SHOTS, `confirm-${tag}.png`) });
    await page.keyboard.press('Tab');
    ok('Tab → confirm button', await page.evaluate(() => document.activeElement?.id === 'confirm-ok'));
    await page.keyboard.press('Enter');
    await page.waitForFunction((m) => document.querySelector('#status-badge')?.textContent?.startsWith(m === 'now' ? 'Sent' : 'Scheduled'), mode, { timeout: 10000 });
    ok(mode === 'now' ? 'sent; delivered to both readers once' : 'scheduled; nothing delivered yet', mode === 'now'
      ? (state().deliveries ?? []).filter((d) => d.to.startsWith('reader')).length === 2 : (state().deliveries ?? []).length === 2);
    ok('fields locked after approval', await page.locator('#f-subject').isDisabled() && await page.locator('#f-intro').isDisabled());
    ok('history shows the steps', (await page.locator('#history').textContent()).includes('approved'));
    await page.screenshot({ path: join(SHOTS, `status-${tag}.png`) });
    if (mode === 'schedule') {
      await page.getByRole('button', { name: 'Cancel schedule' }).click();
      await page.waitForFunction(() => document.querySelector('#status-badge')?.textContent === 'Draft', null, { timeout: 10000 });
      ok('cancel schedule → draft again, editable', !(await page.locator('#f-subject').isDisabled()) && (await page.locator('#message').textContent()).includes('nothing was sent'));
    }
    await ctx.close();
  }

  step('issue list');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  await ctx.addCookies([{ name, value, url: h.BASE }]);
  const page = await ctx.newPage();
  await page.goto(`${h.BASE}/studio/newsletter`, { waitUntil: 'networkidle' });
  ok('history list shows Sent and Draft', (await page.locator('.nl-list').textContent()).includes('Sent') && (await page.locator('.nl-list').textContent()).includes('Draft'));
  ok('no horizontal scrolling on the list', (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
  await page.screenshot({ path: join(SHOTS, 'list-phone.png'), fullPage: true });
  await ctx.close();

  step('console');
  ok('no console errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  console.error(err);
  ok('walkthrough ran to completion', false, String(err?.message ?? err).slice(0, 300));
} finally {
  await browser.close().catch(() => {});
  await h.stop().catch(() => {});
  h.cleanup();
}
process.exit(R.finish() ? 1 : 0);
