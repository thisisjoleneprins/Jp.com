#!/usr/bin/env node
// Phase 6B: accessibility pass through the built app on a DISPOSABLE database, in headless Chrome.
//  - axe-core WCAG 2.1 A/AA rules on every public page, an article, the 404, newsletter status and the Studio
//    screens Jolene uses, at desktop (1280) and phone (390) width. Best-practice findings are reported, not failed.
//  - Keyboard: skip link first and working, a visible focus indicator on every focusable element, no keyboard trap,
//    the phone menu opens and closes from the keyboard.
//  - Reflow: no sideways scrolling at 320 px (WCAG 1.4.10) and with text spacing increased (1.4.12).
// Usage: npm run build && npm run test:a11y   (CHROME_PATH=… if Chrome is not in a standard place)
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { createHarness, reporter } from './harness.mjs';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.error('No Chrome found: set CHROME_PATH.'); process.exit(2); }

const PUBLIC = ['/', '/my-story', '/blog', '/blog/running-late-right-on-time', '/coaching', '/media', '/contact', '/no-such-page', '/newsletter/status?s=link-invalid'];
const STUDIO = ['/studio', '/studio/stories', '/studio/stories/eavesdropping', '/studio/pages', '/studio/pages/coaching', '/studio/images', '/studio/site', '/studio/newsletter'];
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };

const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const report = { axe: {}, bestPractice: {}, keyboard: {}, reflow: {} };
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function axe(page, url, label, { studio = false } = {}) {
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, tags: v.tags, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n').slice(0, 3).join(' / ') })), count: v.nodes.length }));
  });
  const wcag = res.filter((v) => v.tags.some((t) => /^wcag2/.test(t)));
  const bp = res.filter((v) => !v.tags.some((t) => /^wcag2/.test(t)));
  report.axe[label] = wcag; report.bestPractice[label] = bp;
  ok(`${label}: no WCAG 2.1/2.2 AA violations${studio ? ' (Studio)' : ''}`, wcag.length === 0, wcag.map((v) => `${v.id}×${v.count} [${v.impact}] ${v.nodes[0]?.target}`).join(' ; '));
}

async function keyboard(page, label) {
  // 1. First Tab lands on a visible skip link; Enter moves focus to <main>.
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { cls: a.className, text: a.textContent?.trim(), visible: r.width > 1 && r.height > 1 && r.top >= 0 && r.top < innerHeight }; });
  ok(`${label}: first Tab = visible “Skip to content”`, /skip-link/.test(first.cls) && first.visible, JSON.stringify(first));
  await page.keyboard.press('Enter');
  ok(`${label}: skip link moves focus to main`, await page.evaluate(() => document.activeElement?.id === 'main'));
  // 2. Walk every tab stop: each one shows a focus indicator, and we get back out (no trap).
  await page.reload({ waitUntil: 'networkidle' });
  const stops = []; const noRing = [];
  for (let i = 0; i < 250; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const a = document.activeElement; if (!a || a === document.body) return null;
      if (a.dataset.a11yStop) return { seen: true };
      a.dataset.a11yStop = '1';
      const cs = getComputedStyle(a);
      const drawn = (st) => (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0) || (st.boxShadow && st.boxShadow !== 'none');
      // An indicator on the element itself, an underline, or a :focus-within outline on its field wrapper (up to 2 levels).
      const ring = drawn(cs) || cs.textDecorationLine.includes('underline') || [a.parentElement, a.parentElement?.parentElement].some((p) => p && drawn(getComputedStyle(p)));
      const r = a.getBoundingClientRect();
      const id = `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}${a.className && typeof a.className === 'string' ? '.' + a.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
      return { id, ring, text: (a.getAttribute('aria-label') || a.textContent || a.value || '').trim().slice(0, 40), visible: r.width > 0 && r.height > 0 };
    });
    if (!info || info.seen) break; // left the page or wrapped round to an element already visited
    stops.push(`${info.id}|${info.text}`);
    if (info.visible && !info.ring) noRing.push(`${info.id} “${info.text}”`);
  }
  report.keyboard[label] = { stops: stops.length, noRing };
  ok(`${label}: every tab stop shows a focus indicator`, noRing.length === 0, `${stops.length} stops · without indicator: ${noRing.slice(0, 6).join(', ')}`);
  ok(`${label}: no keyboard trap`, stops.length < 250, `${stops.length} stops`);
}

async function reflow(page, url, label) {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(url, { waitUntil: 'networkidle' });
  const w320 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
  const wSpacing = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  report.reflow[label] = { overflow320: w320, overflowTextSpacing: wSpacing };
  ok(`${label}: no sideways scroll at 320 px`, w320 <= 1, `${w320}px`);
  ok(`${label}: no sideways scroll with larger text spacing`, wSpacing <= 1, `${wSpacing}px`);
}

try {
  await h.seed();
  await h.start({ BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://calendly.com/jp-test-account/intro-30' });

  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    step(`axe · public pages · ${vp}`);
    const ctx = await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const p of PUBLIC) { await page.goto(h.BASE + p, { waitUntil: 'networkidle' }); await axe(page, p, `${vp} ${p}`); }
    await ctx.close();
  }

  step('axe · Studio (signed in) · desktop and phone');
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport: size });
    const page = await ctx.newPage();
    await page.goto(h.BASE + '/studio/login', { waitUntil: 'networkidle' });
    await axe(page, '/studio/login', `${vp} /studio/login`, { studio: true });
    await page.fill('#email', h.EMAIL); await page.fill('#password', h.PASSWORD);
    await Promise.all([page.waitForURL((u) => u.pathname.startsWith('/studio') && !u.pathname.endsWith('/login')), page.click('button[type=submit]')]);
    for (const p of STUDIO) { await page.goto(h.BASE + p, { waitUntil: 'networkidle' }); await axe(page, p, `${vp} ${p}`, { studio: true }); }
    await ctx.close();
  }

  step('keyboard · desktop');
  for (const p of ['/', '/blog', '/blog/running-late-right-on-time', '/coaching', '/contact']) {
    const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
    const page = await ctx.newPage(); await page.goto(h.BASE + p, { waitUntil: 'networkidle' });
    await keyboard(page, `desktop ${p}`); await ctx.close();
  }

  step('keyboard · phone menu');
  {
    const ctx = await browser.newContext({ viewport: VIEWPORTS.phone, hasTouch: true });
    const page = await ctx.newPage(); await page.goto(h.BASE + '/', { waitUntil: 'networkidle' });
    const toggle = page.locator('header button[aria-expanded], header [aria-controls]').first();
    const has = await toggle.count();
    ok('phone: header has a menu button with aria-expanded', has > 0);
    if (has) {
      await toggle.focus(); await page.keyboard.press('Enter');
      const opened = await toggle.getAttribute('aria-expanded');
      const linkVisible = await page.evaluate(() => [...document.querySelectorAll('header nav a')].some((a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(a).visibility !== 'hidden'; }));
      ok('phone: Enter opens the menu (aria-expanded=true, links visible)', opened === 'true' && linkVisible, `aria-expanded=${opened}`);
      await page.keyboard.press('Escape');
      const afterEsc = await toggle.getAttribute('aria-expanded');
      ok('phone: Escape closes the menu and focus stays on the button', afterEsc === 'false' && (await page.evaluate(() => document.activeElement?.getAttribute('aria-expanded') !== null)), `aria-expanded=${afterEsc}`);
    }
    await page.goto(h.BASE + '/', { waitUntil: 'networkidle' });
    await keyboard(page, 'phone /'); await ctx.close();
  }

  step('reflow and text spacing');
  {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    for (const p of ['/', '/my-story', '/blog', '/blog/running-late-right-on-time', '/coaching', '/media', '/contact']) await reflow(page, h.BASE + p, p);
    await ctx.close();
  }
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await browser.close().catch(() => {});
  await h.stop();
  h.cleanup(process.argv.includes('--keep'));
  mkdirSync('_work', { recursive: true });
  const file = `_work/a11y-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`report: ${file}`);
}
process.exit(R.finish() ? 1 : 0);
