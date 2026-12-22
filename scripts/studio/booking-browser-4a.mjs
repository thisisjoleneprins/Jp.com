#!/usr/bin/env node
// Phase 4A browser walkthrough (desktop 1440 px, phone 390 px, keyboard, blocked script, Studio preview).
// The scheduler is an INTERCEPTED FIXTURE defined in this file: requests to Calendly's script and the test event are
// answered by the test runner, never by the network or the site. Uses installed Chrome, Brave or Chromium (or CHROME_PATH).
// Usage: npm run build && npm run test:4a:browser
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { createHarness, reporter } from './harness.mjs';

const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.log('SKIP: no Chrome, Brave or Chromium found (set CHROME_PATH) — browser checks not run.'); process.exit(0); }
console.log(`browser: ${CHROME}`);
const EVENT = 'https://calendly.com/jp-test-account/intro-30';
const FIXTURE_JS = `window.Calendly = { initInlineWidget({ url, parentElement }) {
  const f = document.createElement('iframe'); f.src = url + '?embed_domain=' + location.host + '&embed_type=Inline'; parentElement.append(f); } };`;
const FIXTURE_HTML = `<!doctype html><title>Fixture</title><body style="font:16px sans-serif;margin:0;padding:24px">
<h1>Test fixture scheduler</h1><p>Intercepted by the test runner. No real calendar.</p><button>10:00</button> <button>10:30</button>
<script>parent.postMessage({ event: 'calendly.page_height', payload: { height: '820px' } }, '*')</script></body>`;

// Cal.com fixture: processes the documented snippet's queue (init / on / inline) and renders a frame inside a
// shadow root, as Cal.com's embed does.
const CAL_EVENT = 'https://cal.com/jp-test-account/intro-30';
const CAL_FIXTURE_JS = `(function () {
  const C = window.Cal, handlers = {};
  function run(args) {
    const [m, o] = args;
    if (m === 'on') (handlers[o.action] = handlers[o.action] || []).push(o.callback);
    if (m === 'inline') {
      const el = typeof o.elementOrSelector === 'string' ? document.querySelector(o.elementOrSelector) : o.elementOrSelector;
      const host = document.createElement('cal-inline'); const root = host.attachShadow({ mode: 'open' });
      const f = document.createElement('iframe'); f.src = 'https://cal.com/' + o.calLink + '?embed=1'; f.style.cssText = 'width:100%;height:700px;border:0';
      root.append(f); el.append(host);
      setTimeout(() => (handlers.linkReady || []).forEach((cb) => cb({ detail: {} })), 50);
    }
  }
  const queued = C.q || []; C.q = { push: run }; queued.forEach(run);
})();`;
const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];
async function context(viewport, { block = false } = {}) {
  const ctx = await browser.newContext(viewport);
  const calls = [];
  await ctx.route(/calendly\.com|(^|\/\/|\.)cal\.com/, (route) => {
    const u = route.request().url(); calls.push(u);
    if (block) return route.abort('blockedbyclient');
    if (u.startsWith('https://assets.calendly.com/assets/external/widget.js')) return route.fulfill({ contentType: 'application/javascript', body: FIXTURE_JS });
    if (u.startsWith(EVENT) || u.startsWith(CAL_EVENT)) return route.fulfill({ contentType: 'text/html', body: FIXTURE_HTML });
    if (u.startsWith('https://app.cal.com/embed/embed.js')) return route.fulfill({ contentType: 'application/javascript', body: CAL_FIXTURE_JS });
    return route.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/blockedbyclient|ERR_BLOCKED|status of 404/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, calls };
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

try {
  await h.seed();
  await h.start({ BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: EVENT });
  const B = h.BASE;

  step('desktop · keyboard');
  {
    const { page, calls, ctx } = await context({ viewport: { width: 1440, height: 900 } });
    for (const path of ['/', '/my-story', '/blog', '/contact', '/media', '/blog/my-colleague-is-acting-strange']) { await page.goto(B + path); await page.waitForLoadState('networkidle'); }
    ok('other pages make no scheduler requests', calls.length === 0, String(calls.length));
    await page.goto(B + '/coaching'); await page.waitForLoadState('networkidle');
    ok('Coaching does not contact the scheduler before activation', calls.length === 0);
    for (const id of ['organisations', 'individuals', 'artists']) await page.locator(`#${id} .tile__toggle`).click();
    ok('organisations CTA keeps its enquiry', (await page.locator('#organisations .tile__cta').getAttribute('href')) === '/contact#organisations');
    await page.locator('#individuals .tile__cta').click();
    await page.waitForFunction(() => location.hash === '#book');
    ok('intake CTA leads to the booking section and focus follows', await page.evaluate(() => document.activeElement?.id === 'book'));
    await page.locator('.booking__open').focus(); await page.keyboard.press('Enter');
    await page.waitForSelector('#booking-calendar iframe[title]');
    ok('Enter opens the scheduler; region and frame are named', (await page.locator('#booking-calendar').getAttribute('aria-label')) === 'Booking calendar (Calendly)' && (await page.locator('#booking-calendar iframe').getAttribute('title')) === 'Booking calendar (Calendly)');
    ok('activation loads the provider script and the event', calls.some((c) => c.includes('widget.js')) && calls.some((c) => c.startsWith(EVENT)));
    await page.waitForTimeout(600);
    const hgt = await page.locator('.booking__frame').evaluate((e) => e.getBoundingClientRect().height);
    ok('space reserved for the scheduler', hgt >= 700, `${Math.round(hgt)} px`);
    ok('no horizontal overflow', (await overflow(page)) <= 0);
    ok('the site shows no booking confirmation', !/booking (is )?confirmed|you(’|')re booked/i.test(await page.content()));
    ok('hosted link and enquiry stay available', (await page.locator('.booking__hosted').getAttribute('href')) === EVENT && (await page.locator('.booking__enquiry a').getAttribute('href')) === '/contact#coaching');
    const [popup] = await Promise.all([ctx.waitForEvent('page'), page.locator('.booking__hosted').click()]);
    await popup.waitForLoadState();
    ok('hosted booking link opens the event page directly (no script needed)', popup.url().startsWith(EVENT));
    await popup.close();
    await page.goto(B + '/coaching');
    ok('closing CTA → booking section', (await page.locator('.coach-closing a.btn').getAttribute('href')) === '#book');
    await ctx.close();
  }

  step('script blocked');
  {
    const { page, ctx } = await context({ viewport: { width: 1440, height: 900 } }, { block: true });
    await page.goto(B + '/coaching#book'); await page.click('.booking__open');
    await page.waitForSelector('#booking-calendar.is-failed');
    ok('clear message with hosted link and enquiry', /couldn’t load/.test(await page.textContent('.booking__status')) && await page.locator('.booking__status a[href="/contact#coaching"]').isVisible() && await page.locator(`.booking__status a[href="${EVENT}"]`).isVisible());
    ok('can try again', (await page.locator('.booking__open').textContent()) === 'Try again' && await page.locator('.booking__open').isEnabled());
    await ctx.close();
  }

  step('phone 390 px');
  {
    const { page, calls, ctx } = await context({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(B + '/coaching'); await page.waitForLoadState('networkidle');
    ok('no scheduler requests on load, no overflow', calls.length === 0 && (await overflow(page)) <= 0);
    await page.locator('#artists .tile__toggle').tap(); await page.locator('#artists .tile__cta').tap();
    await page.waitForFunction(() => location.hash === '#book');
    await page.locator('.booking__open').tap(); await page.waitForSelector('#booking-calendar iframe'); await page.waitForTimeout(600);
    const w = await page.locator('#booking-calendar iframe').evaluate((e) => e.getBoundingClientRect().width);
    ok('scheduler fits the screen (≥ 320 px, no horizontal scrolling)', (await overflow(page)) <= 0 && w >= 320 && w <= 391, `${Math.round(w)} px`);
    await ctx.close();
  }

  step('Studio preview');
  {
    const { page, calls, ctx } = await context({ viewport: { width: 1440, height: 900 } });
    await page.goto(B + '/studio/login'); await page.fill('#email', h.EMAIL); await page.fill('#password', h.PASSWORD); await page.click('button[type=submit]');
    await page.waitForURL((u) => !u.pathname.includes('login'));
    await page.goto(B + '/studio/preview/page/coaching'); await page.waitForLoadState('networkidle');
    ok('placeholder only, no scheduler requests', calls.length === 0 && await page.locator('.booking__preview').isVisible() && (await page.locator('.booking__open').count()) === 0);
    await ctx.close();
  }
  await h.stop();
  step('Cal.com (Apple Calendar route)');
  await h.start({ BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: CAL_EVENT });
  {
    const { page, calls, ctx } = await context({ viewport: { width: 1440, height: 900 } });
    await page.goto(B + '/coaching'); await page.waitForLoadState('networkidle');
    ok('no Cal.com requests before activation', calls.length === 0);
    await page.locator('.booking__open').focus(); await page.keyboard.press('Enter');
    await page.waitForSelector('#booking-calendar.is-ready');
    const named = await page.evaluate(() => [...document.querySelectorAll('#booking-calendar *')].map((e) => e.shadowRoot?.querySelector('iframe')).find(Boolean)?.title);
    ok('Enter opens the Cal.com scheduler; frame inside the shadow DOM is named', named === 'Booking calendar (Cal.com)' && (await page.locator('#booking-calendar').getAttribute('aria-label')) === 'Booking calendar (Cal.com)');
    ok('loads Cal.com’s embed script and the event', calls.some((c) => c.includes('app.cal.com/embed/embed.js')) && calls.some((c) => c.startsWith(CAL_EVENT)));
    ok('no overflow; hosted link and enquiry kept', (await overflow(page)) <= 0 && (await page.locator('.booking__hosted').getAttribute('href')) === CAL_EVENT && (await page.locator('.booking__enquiry a').getAttribute('href')) === '/contact#coaching');
    await ctx.close();
  }
  {
    const { page, ctx } = await context({ viewport: { width: 1440, height: 900 } }, { block: true });
    await page.goto(B + '/coaching#book'); await page.click('.booking__open');
    await page.waitForSelector('#booking-calendar.is-failed');
    ok('blocked Cal.com script: message with hosted link and enquiry', await page.locator(`.booking__status a[href="${CAL_EVENT}"]`).isVisible() && await page.locator('.booking__status a[href="/contact#coaching"]').isVisible());
    await ctx.close();
  }
  {
    const { page, ctx } = await context({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(B + '/coaching#book'); await page.locator('.booking__open').tap(); await page.waitForSelector('#booking-calendar.is-ready');
    const w = await page.evaluate(() => [...document.querySelectorAll('#booking-calendar *')].map((e) => e.shadowRoot?.querySelector('iframe')).find(Boolean)?.getBoundingClientRect().width ?? 0);
    ok('phone: Cal.com scheduler fits (≥ 320 px), no overflow', (await overflow(page)) <= 0 && w >= 320 && w <= 391, `${Math.round(w)} px`);
    await ctx.close();
  }
  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await browser.close();
  await h.stop();
  h.cleanup();
}
process.exit(R.finish() ? 1 : 0);
