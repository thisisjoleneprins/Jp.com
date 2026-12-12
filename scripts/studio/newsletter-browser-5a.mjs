#!/usr/bin/env node
// Phase 5A browser walkthrough: footer sign-up and confirmation by keyboard at desktop (1440 px) and phone (390 px),
// with the test provider (nothing is sent). Uses installed Chrome, Brave or Chromium (or CHROME_PATH); skips if none.
// Screenshots go to SHOTS_DIR (default: a temp folder) for the review.
// Usage: npm run build && npm run test:5a:browser
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHarness, reporter } from './harness.mjs';

const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.log('SKIP: no Chrome, Brave or Chromium found (set CHROME_PATH) — browser checks not run.'); process.exit(0); }
const SHOTS = process.env.SHOTS_DIR || mkdtempSync(join(tmpdir(), 'jp-5a-shots-'));
mkdirSync(SHOTS, { recursive: true });
console.log(`browser: ${CHROME}\nscreenshots: ${SHOTS}`);

const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const FAKE = join(h.dir, 'fake');
const LIVE = { NEWSLETTER_SIGNUP_ENABLED: 'true', NEWSLETTER_PROVIDER: 'fake', NEWSLETTER_FAKE_DIR: FAKE, NEWSLETTER_SITE_URL: h.BASE };
const outbox = () => (existsSync(join(FAKE, 'state.json')) ? JSON.parse(readFileSync(join(FAKE, 'state.json'), 'utf8')).outbox : []);
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

const active = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { tag: a?.tagName, name: a?.getAttribute('name'), value: a?.getAttribute('value'), cls: a?.className, text: a?.textContent?.trim().slice(0, 60), type: a?.getAttribute('type') };
});
async function tabTo(page, match, max = 60) {
  for (let i = 0; i < max; i++) { await page.keyboard.press('Tab'); if (match(await active(page))) return i + 1; }
  return 0;
}

try {
  await h.seed();
  await h.withDb((db) => db.query(`UPDATE content_documents SET published = jsonb_set(published, '{footer,newsletterEnabled}', 'true'), draft = jsonb_set(draft, '{footer,newsletterEnabled}', 'true') WHERE kind = 'settings'`));
  await h.start(LIVE);

  for (const [label, viewport] of [['desktop 1440', { width: 1440, height: 900 }], ['phone 390', { width: 390, height: 844 }]]) {
    step(`footer sign-up · ${label}`);
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(label.startsWith('phone') ? { isMobile: true, hasTouch: true } : {}) });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
    await page.goto(`${h.BASE}/`, { waitUntil: 'networkidle' });
    const form = page.locator('form.nl-form');
    await form.scrollIntoViewIfNeeded();
    ok('form visible', await form.isVisible());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok('no horizontal scrolling', overflow <= 1, `${overflow}px`);
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.nl-check, #nl-email, .nl-form__submit')].map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; }));
    ok('touch targets at least 44 px tall', boxes.every((b) => b.h >= 43.5), JSON.stringify(boxes.map((b) => Math.round(b.h))));
    if (label.startsWith('phone')) {
      const [input, button] = await page.evaluate(() => ['#nl-email', '.nl-form__submit'].map((s) => document.querySelector(s).getBoundingClientRect().width));
      ok('phone: email field and button full width', input > 300 && button > 300, `${Math.round(input)} / ${Math.round(button)}`);
    }
    await page.locator('.site-footer__nav a').last().focus();
    let n = await tabTo(page, (a) => a.value === 'beyond-two-worlds', 3);
    ok('Tab from the footer menu reaches the first collection', n === 1, String(n));
    const ring = await page.evaluate(() => getComputedStyle(document.querySelector('.nl-check input:focus-visible + .nl-check__box') ?? document.body).outlineStyle);
    ok('visible focus ring on the checkbox', ring === 'solid', ring);
    await page.keyboard.press('Tab');
    ok('Tab → second collection', (await active(page)).value === 'beyond-the-work');
    await page.keyboard.press('Tab');
    ok('Tab → email field', (await active(page)).name === 'email');
    await page.keyboard.press('Tab');
    ok('Tab → Subscribe (honeypot skipped)', (await active(page)).text === 'Subscribe');
    await form.screenshot({ path: join(SHOTS, `footer-${label.split(' ')[0]}-empty.png`) });

    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    let err = await page.locator('#nl-error').textContent();
    ok('no collection → message, focus on the first choice', err === 'Choose at least one collection.' && (await active(page)).value === 'beyond-two-worlds');
    ok('fieldset marked invalid', (await page.locator('.nl-form__choices').getAttribute('aria-invalid')) === 'true');
    await page.keyboard.press('Space');
    ok('Space checks the collection, message clears', await page.locator('input[value="beyond-two-worlds"]').isChecked() && await page.locator('#nl-error').isHidden());
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    err = await page.locator('#nl-error').textContent();
    ok('empty email → message, focus on the email field', err === 'Enter a valid email address.' && (await active(page)).name === 'email' && (await page.locator('#nl-email').getAttribute('aria-invalid')) === 'true');
    await form.screenshot({ path: join(SHOTS, `footer-${label.split(' ')[0]}-error.png`) });
    const addr = `reader-${label.split(' ')[0]}@example.test`;
    await page.keyboard.type(addr);
    await page.keyboard.press('Enter');
    await page.locator('.nl-form__status:not(:empty)').waitFor({ timeout: 5000 });
    const status = await page.locator('.nl-form__status').textContent();
    ok('Enter in the email field submits; inbox message shown', status.startsWith('Check your inbox.'), status);
    ok('focus moves to the message', (await active(page)).cls?.includes('nl-form__status'));
    ok('form reset after success', !(await page.locator('input[value="beyond-two-worlds"]').isChecked()) && (await page.locator('#nl-email').inputValue()) === '');
    ok('URL unchanged, no address in it', page.url() === `${h.BASE}/`);
    await form.screenshot({ path: join(SHOTS, `footer-${label.split(' ')[0]}-sent.png`) });

    step(`confirmation page · ${label}`);
    const link = outbox().filter((m) => m.to === addr).at(-1)?.text.match(/https?:\/\/\S+\/newsletter\/confirm\?token=\S+/)?.[0];
    ok('confirmation email received by the test provider', !!link);
    await page.goto(link, { waitUntil: 'networkidle' });
    ok('page title and choice shown', (await page.locator('h1').textContent()) === 'Confirm your subscription' && (await page.locator('.nl-page__lead').textContent()).includes('Beyond Two Worlds'));
    await page.screenshot({ path: join(SHOTS, `confirm-${label.split(' ')[0]}.png`), fullPage: false });
    n = await tabTo(page, (a) => a.text === 'Confirm subscription');
    ok('keyboard reaches “Confirm subscription”', n > 0 && n <= 12, `${n} tabs`);
    await Promise.all([page.waitForURL(/\/newsletter\/status\?s=/, { timeout: 10000 }), page.keyboard.press('Enter')]);
    ok('Enter confirms → “You’re subscribed”, token gone from the URL', (await page.locator('h1').textContent()) === 'You’re subscribed' && page.url().endsWith('?s=confirmed'), page.url().replace(h.BASE, ''));
    await page.screenshot({ path: join(SHOTS, `subscribed-${label.split(' ')[0]}.png`) });
    await page.goto(link, { waitUntil: 'networkidle' });
    ok('opening the link again → already used', (await page.locator('h1').textContent()) === 'This link has already been used');
    await ctx.close();
  }

  step('without JavaScript');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(`${h.BASE}/`);
  await page.locator('input[value="beyond-the-work"]').check();
  await page.locator('#nl-email').fill('nojs@example.test');
  await Promise.all([page.waitForURL(/\/newsletter\/status\?s=check-email$/), page.locator('.nl-form__submit').click()]);
  ok('plain form post → status page “Check your inbox”', (await page.locator('h1').textContent()) === 'Check your inbox');
  await ctx.close();

  step('console');
  ok('no console errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  console.error(err);
  ok('walkthrough ran to completion', false, String(err?.message ?? err));
} finally {
  await browser.close().catch(() => {});
  await h.stop().catch(() => {});
  h.cleanup();
}
process.exit(R.finish() ? 1 : 0);
