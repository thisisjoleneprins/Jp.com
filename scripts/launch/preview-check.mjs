#!/usr/bin/env node
// Phase 6A · prove a deployed preview works (run from the Mac; the preview must be reachable from this computer).
//   PREVIEW_URL=https://<project>-git-staging-<team>.vercel.app  node scripts/launch/preview-check.mjs [--ai] [--no-browser]
// Reads PREVIEW_URL, VERCEL_AUTOMATION_BYPASS_SECRET, PREVIEW_STUDIO_EMAIL and PREVIEW_STUDIO_PASSWORD from the
// environment or from .env.preview-check.local (git-ignored); asks for the password if missing. Secrets are sent only
// in headers to the preview, never in URLs, and never printed or written to the report.
// What it does on the PREVIEW (never production): public pages and headers; private routes; Studio sign-in; a
// disposable story published → visible to a signed-out visitor (article, blog, search) → unpublished → gone; a
// disposable image uploaded (private) → published (public, immutable) → retired; optionally one AI suggestion; page
// weight and LCP at phone width in Chrome. Writes _work/preview-check-<time>.json.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';

const fileEnv = existsSync('.env.preview-check.local')
  ? Object.fromEntries(readFileSync('.env.preview-check.local', 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, '$2')]))
  : {};
const env = (k) => process.env[k] || fileEnv[k] || '';
const BASE = env('PREVIEW_URL').replace(/\/$/, '');
const BYPASS = env('VERCEL_AUTOMATION_BYPASS_SECRET');
const EMAIL = env('PREVIEW_STUDIO_EMAIL');
const flags = new Set(process.argv.slice(2));
if (!/^https?:\/\/[^/]+$/.test(BASE)) { console.error('Set PREVIEW_URL to the preview origin, e.g. https://jp-com-git-staging-<team>.vercel.app'); process.exit(2); }
if (/(^|\.)joleneprins\.com$/.test(new URL(BASE).hostname) && !flags.has('--allow-production-host')) { console.error('Refusing: this checker publishes a test story and image. Point it at a PREVIEW, not joleneprins.com.'); process.exit(2); }
if (!EMAIL) { console.error('Set PREVIEW_STUDIO_EMAIL (the preview’s own Studio owner).'); process.exit(2); }
async function hidden(q) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); };
  const a = await new Promise((r) => rl.question(q, r)); rl.close(); process.stdout.write('\n'); return a;
}
const PASSWORD = env('PREVIEW_STUDIO_PASSWORD') || await hidden('Preview Studio password (not shown): ');

const results = []; let section = '';
const step = (s) => { section = s; console.log(`\n== ${s}`); };
const ok = (name, cond, detail = '') => { results.push({ status: cond ? 'PASS' : 'FAIL', section, name, detail: String(detail).slice(0, 300) }); console.log(`${cond ? 'PASS' : 'FAIL'} | ${name}${detail ? ` | ${String(detail).slice(0, 200)}` : ''}`); };
const info = (name, detail) => { results.push({ status: 'INFO', section, name, detail: String(detail).slice(0, 300) }); console.log(`INFO | ${name} | ${detail}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cookie = '';
async function req(path, { method = 'GET', json, form, multipart, auth = false, bypass = true, headers = {} } = {}) {
  const h = { ...headers };
  if (bypass && BYPASS) h['x-vercel-protection-bypass'] = BYPASS;
  if (auth && cookie) h.cookie = cookie;
  if (method !== 'GET' && method !== 'HEAD') h.origin = BASE;
  let body;
  if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
  if (multipart) body = multipart;
  const t0 = Date.now();
  const res = await fetch(BASE + path, { method, headers: h, body, redirect: 'manual', signal: AbortSignal.timeout(30000) });
  for (const c of res.headers.getSetCookie?.() ?? []) { const [pair] = c.split(';'); if (pair.startsWith('jp_studio=')) cookie = pair; }
  const buf = Buffer.from(await res.arrayBuffer());
  let data; try { data = JSON.parse(buf.toString('utf8')); } catch {}
  return { status: res.status, headers: res.headers, text: buf.toString('utf8'), json: data, bytes: buf, ms: Date.now() - t0, location: res.headers.get('location') };
}
const hdr = (r, k) => r.headers.get(k) ?? '';

try {
  step('reachability and protection');
  const open = await req('/', { bypass: false });
  const protectedPreview = open.status === 401 || open.status === 403 || (open.status >= 300 && open.status < 400 && /vercel\.com\/(login|sso)/.test(open.location ?? ''));
  if (BYPASS) ok('preview is protected (signed-out visitors without access are refused)', protectedPreview, `status ${open.status}`);
  else info('no automation bypass set: checking as an unprotected preview', `status ${open.status}`);
  const home = await req('/');
  ok('home reachable with access', home.status === 200, `status ${home.status} · ${home.ms} ms`);

  step('public pages');
  const index = await req('/search-index.json');
  ok('search index', index.status === 200 && Array.isArray(index.json?.stories ?? index.json), `${index.status}`);
  const stories = (index.json?.stories ?? index.json ?? []);
  const article = stories[0] && `/blog/${stories[0].slug ?? stories[0].id}`;
  for (const p of ['/', '/my-story', '/blog', '/coaching', '/contact', '/media', article].filter(Boolean)) {
    const a = await req(p); const b = await req(p);
    ok(`${p} → 200, kept out of search`, a.status === 200 && /<meta name="robots" content="noindex"/.test(a.text), `${a.status} · ${Math.round(a.bytes.length / 1024)} KB HTML · cache ${hdr(b, 'x-vercel-cache') || 'n/a'} · x-robots-tag ${hdr(a, 'x-robots-tag') || 'none'}`);
  }
  const nf = await req('/no-such-page-preview-check');
  ok('unknown page → 404 page', nf.status === 404 && nf.text.includes('<main'), `${nf.status}`);
  const robots = await req('/robots.txt');
  ok('robots.txt closed on the preview (indexing gate)', robots.status === 200 && /^Disallow: \/$/m.test(robots.text) && !/Sitemap:/.test(robots.text), robots.text.trim().replace(/\n/g, ' | '));
  const sm = await req('/sitemap.xml');
  const locs = [...(sm.text ?? '').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  ok('sitemap.xml: canonical public pages + published articles', sm.status === 200 && locs.length === 6 + stories.length && locs.every((u) => u.startsWith('https://joleneprins.com/')) && (!article || locs.includes(`https://joleneprins.com${article}`)), `${sm.status} · ${locs.length} URLs`);
  const css = home.text.match(/href="(\/_astro\/[^"]+\.css)"/)?.[1];
  if (css) { const c = await req(css); ok('hashed CSS cached for a year', c.status === 200 && /immutable/.test(hdr(c, 'cache-control')), hdr(c, 'cache-control')); }
  const media = home.text.match(/(\/media\/[^"\s,]+\.(?:avif|webp|jpg))/)?.[1];
  const local = /^(localhost|127\.0\.0\.1)$/.test(new URL(BASE).hostname);
  if (media) {
    const m = await req(media);
    if (local) info('committed /media file served (immutable caching is added by the Vercel build only)', `${m.status} ${hdr(m, 'content-type')}`);
    else ok('committed /media file served, immutable cache', m.status === 200 && /immutable/.test(hdr(m, 'cache-control')), `${hdr(m, 'content-type')} · ${hdr(m, 'cache-control')}`);
  }

  step('private routes');
  let r = await req('/studio');
  ok('signed-out /studio → sign-in, not cached', r.status === 303 && /\/studio\/login/.test(r.location ?? '') && /no-store/.test(hdr(r, 'cache-control')), `${r.status} ${hdr(r, 'cache-control')}`);
  r = await req('/studio/login');
  ok('sign-in page private and noindex', r.status === 200 && /no-store/.test(hdr(r, 'cache-control')) && /noindex/.test(hdr(r, 'x-robots-tag')), hdr(r, 'cache-control'));
  for (const p of ['/api/studio/images', '/api/studio/docs/page/home', '/api/studio/newsletter']) {
    const x = await req(p, { method: p.endsWith('newsletter') ? 'POST' : 'GET', json: p.endsWith('newsletter') ? {} : undefined });
    ok(`signed-out ${p} → 401, not cached`, x.status === 401 && /no-store/.test(hdr(x, 'cache-control')), `${x.status}`);
  }
  r = await req('/newsletter/status?s=check-email');
  ok('newsletter status page not cached, noindex', /no-store/.test(hdr(r, 'cache-control')) && /noindex/.test(hdr(r, 'x-robots-tag')), `${r.status} ${hdr(r, 'cache-control')}`);

  step('Studio sign-in');
  r = await req('/api/studio/session', { method: 'POST', form: { email: EMAIL, password: PASSWORD, next: '/studio' } });
  ok('owner signs in (secure, HttpOnly session)', r.status === 303 && r.location === '/studio' && !!cookie, `${r.status} → ${r.location}`);
  if (!cookie) throw new Error('Sign-in failed: check PREVIEW_STUDIO_EMAIL / password for THIS preview.');
  r = await req('/studio', { auth: true });
  ok('Studio overview loads, private', r.status === 200 && /no-store/.test(hdr(r, 'cache-control')), `${r.status}`);

  step('disposable story: publish → visible to visitors → unpublish');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const title = `Preview check ${stamp}`;
  r = await req('/api/studio/stories', { method: 'POST', auth: true, form: { title, collection: 'beyond-the-work' } });
  const storyId = r.location?.match(/\/studio\/stories\/([a-z0-9-]+)/)?.[1];
  ok('draft story created', !!storyId, `${r.status}`);
  const images = (await req('/api/studio/images', { auth: true })).json?.images ?? [];
  const pic = images.find((i) => i.published && !i.needsAlt);
  let doc = (await req(`/api/studio/stories/${storyId}`, { auth: true })).json;
  r = await req(`/api/studio/stories/${storyId}`, { method: 'PUT', auth: true, json: { version: doc.version, story: {
    title, excerpt: 'A disposable story created by the preview check. It is removed from the site again within a minute.', collection: 'beyond-the-work', mainImage: pic?.id ?? '',
    body: [{ type: 'paragraph', text: `Preview check ${stamp}: this story proves that publishing reaches signed-out visitors through the page cache.` }] } } });
  ok('draft saved', r.status === 200, `${r.status} ${r.json?.error ?? ''}`);
  const slug = r.json?.doc?.draft?.slug ?? storyId;
  ok('draft is not public', (await req(`/blog/${slug}`)).status === 404);
  r = await req(`/api/studio/stories/${storyId}/publish`, { method: 'POST', auth: true, json: { version: r.json.doc.version } });
  ok('published, cached pages refreshed', r.status === 200 && (r.json?.live?.failed?.length ?? 0) === 0, `${r.status} · mode ${r.json?.live?.mode} · refreshed ${r.json?.live?.refreshed} · failed ${(r.json?.live?.failed ?? []).slice(0, 3).join(', ')}`);
  const tPub = Date.now();
  let seen = { article: false, blog: false, search: false, sitemap: false };
  for (let i = 0; i < 20 && !(seen.article && seen.blog && seen.search && seen.sitemap); i++) {
    if (!seen.article) { const ar = await req(`/blog/${slug}`); seen.article = ar.text.includes(title); seen.lastArticle = `${ar.status} · x-vercel-cache ${hdr(ar, 'x-vercel-cache') || 'n/a'} · age ${hdr(ar, 'age') || 'n/a'}`; }
    if (!seen.blog) seen.blog = (await req('/blog')).text.includes(title);
    if (!seen.search) seen.search = (await req('/search-index.json')).text.includes(title);
    if (!seen.sitemap) seen.sitemap = (await req('/sitemap.xml')).text.includes(`/blog/${slug}<`);
    if (!(seen.article && seen.blog && seen.search && seen.sitemap)) await sleep(1500);
  }
  ok('signed-out visitor sees it on the article, blog, search and sitemap', seen.article && seen.blog && seen.search && seen.sitemap, `${JSON.stringify(seen)} after ${Math.round((Date.now() - tPub) / 1000)} s`);
  r = await req(`/api/studio/stories/${storyId}/unpublish`, { method: 'POST', auth: true, json: {} });
  ok('unpublished, cached pages refreshed', r.status === 200 && (r.json?.live?.failed?.length ?? 0) === 0, `${r.status} · failed ${(r.json?.live?.failed ?? []).slice(0, 3).join(', ')}`);
  let gone = { article: false, blog: false, search: false, sitemap: false };
  for (let i = 0; i < 20 && !(gone.article && gone.blog && gone.search && gone.sitemap); i++) {
    if (!gone.article) gone.article = (await req(`/blog/${slug}`)).status === 404;
    if (!gone.blog) gone.blog = !(await req('/blog')).text.includes(title);
    if (!gone.search) gone.search = !(await req('/search-index.json')).text.includes(title);
    if (!gone.sitemap) gone.sitemap = !(await req('/sitemap.xml')).text.includes(`/blog/${slug}<`);
    if (!(gone.article && gone.blog && gone.search && gone.sitemap)) await sleep(1500);
  }
  ok('gone again for visitors (article 404, blog, search, sitemap)', gone.article && gone.blog && gone.search && gone.sitemap, JSON.stringify(gone));
  info('the test story stays as a private draft in the PREVIEW database', `/studio/stories/${storyId}`);

  step('disposable image: upload (private) → publish → retire');
  const sharp = (await import('sharp')).default;
  const jpeg = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: { r: 60, g: 110, b: 150 } } })
    .composite([{ input: Buffer.from(`<svg width="1800" height="1200"><rect x="200" y="200" width="1400" height="800" fill="#e9d8b5"/><text x="900" y="640" font-size="120" text-anchor="middle" fill="#140404">${stamp}</text></svg>`) }])
    .jpeg({ quality: 85 }).toBuffer();
  const fd = new FormData(); fd.append('file', new Blob([jpeg], { type: 'image/jpeg' }), `preview-check-${stamp}.jpg`); fd.append('alt', `Preview check image ${stamp}`);
  r = await req('/api/studio/images', { method: 'POST', auth: true, multipart: fd });
  const img = r.json?.doc;
  ok('upload processed in the function (AVIF/WebP ladder + JPEG)', r.status === 201 && img?.draft?.sources?.webp?.length >= 2 && img?.draft?.sources?.jpg?.length === 1, `${r.status} · ${r.ms} ms · ${r.json?.error ?? ''}`);
  if (img) {
    const urls = ['avif', 'webp', 'jpg'].map((f) => img.draft.sources[f]?.at(-1)?.[1]).filter(Boolean);
    ok('draft image is private', (await req(urls[0])).status === 404);
    const own = await req(urls[1], { auth: true });
    ok('owner can see the draft image', own.status === 200 && own.bytes.length > 1000, `${own.status} ${hdr(own, 'content-type')}`);
    r = await req(`/api/studio/images/${img.id}/publish`, { method: 'POST', auth: true, json: { version: img.version } });
    ok('image published', r.status === 200, `${r.status} ${r.json?.error ?? ''}`);
    for (const u of urls) {
      const f = await req(u);
      let meta = {}; try { meta = await sharp(f.bytes).metadata(); } catch {}
      ok(`public ${u.split('.').pop()} served from Blob: real image, immutable`, f.status === 200 && /immutable/.test(hdr(f, 'cache-control')) && meta.width > 0, `${hdr(f, 'content-type')} · ${meta.format} ${meta.width}×${meta.height} · ${Math.round(f.bytes.length / 1024)} KB`);
    }
    r = await req(`/api/studio/images/${img.id}`, { method: 'DELETE', auth: true });
    ok('image retired (deleted)', r.status === 200, `${r.status} ${r.json?.error ?? ''}`);
    // Diagnose where a retired image is still coming from: the app (no cache) vs Vercel's CDN copy.
    const fresh = await req(`${urls[1]}?after-delete=${stamp}`);
    info('retired image via a fresh cache key (asks the app directly)', `${fresh.status} · x-vercel-cache ${hdr(fresh, 'x-vercel-cache') || 'n/a'}`);
    const t0 = Date.now(); let last;
    for (let i = 0; i < 13; i++) { last = await req(urls[1]); if (last.status === 404) break; await sleep(5000); }
    ok('retired image no longer served', last.status === 404, `${last.status} after ${Math.round((Date.now() - t0) / 1000)} s · x-vercel-cache ${hdr(last, 'x-vercel-cache') || 'n/a'} · age ${hdr(last, 'age') || 'n/a'} · ${hdr(last, 'cache-control')}`);
  }

  if (flags.has('--ai')) {
    step('AI suggestion (one call)');
    r = await req('/api/studio/ai', { method: 'POST', auth: true, json: { kind: 'page', id: 'my-story', field: 'Preview check', text: 'Living between two countries taught me that home is not one place but a set of people, habits and small rituals that travel with you.', instruction: 'Shorten this' } });
    ok('suggestion returned (nothing saved)', r.status === 200 && !!r.json?.text, `${r.status} · provider ${r.json?.provider ?? '-'} · model ${r.json?.model ?? '-'} · ${r.json?.error ?? ''}`);
  }

  if (!flags.has('--no-browser')) {
    step('phone-width weight and LCP (Chrome)');
    const { chromium } = await import('playwright-core');
    const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
    if (!CHROME) info('no Chrome/Brave found', 'phone measurements skipped');
    else {
      const browser = await chromium.launch({ executablePath: CHROME, headless: true });
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {} });
      for (const p of ['/', '/blog', article].filter(Boolean)) {
        const page = await ctx.newPage();
        await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(1500);
        const m = await page.evaluate(() => new Promise((resolve) => {
          let lcp = 0;
          new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = Math.max(lcp, e.startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
          setTimeout(() => {
            const res = performance.getEntriesByType('resource'); const nav = performance.getEntriesByType('navigation')[0];
            const total = res.reduce((s, e) => s + (e.transferSize || 0), nav?.transferSize || 0);
            const img = res.filter((e) => e.initiatorType === 'img' || /\.(avif|webp|jpe?g)(\?|$)/.test(e.name)).reduce((s, e) => s + (e.transferSize || 0), 0);
            resolve({ lcp: Math.round(lcp), kb: Math.round(total / 1024), imgKb: Math.round(img / 1024), requests: res.length + 1, overflow: document.documentElement.scrollWidth - innerWidth });
          }, 300);
        }));
        ok(`${p} at 390 px: no sideways scroll`, m.overflow <= 1, `${m.kb} KB transferred (${m.imgKb} KB images) · ${m.requests} requests · LCP ${m.lcp} ms (this connection)`);
        await page.close();
      }
      await browser.close();
    }
  }
} catch (err) {
  ok('check ran to completion', false, err?.message ?? err);
} finally {
  if (cookie) await req('/api/studio/session/end', { method: 'POST', auth: true }).catch(() => {});
  mkdirSync('_work', { recursive: true });
  const file = `_work/preview-check-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify({ preview: BASE, at: new Date().toISOString(), results }, null, 2));
  const failed = results.filter((x) => x.status === 'FAIL').length;
  console.log(`\n${results.filter((x) => x.status === 'PASS').length} pass / ${failed} fail · report: ${file}`);
  process.exit(failed ? 1 : 0);
}
