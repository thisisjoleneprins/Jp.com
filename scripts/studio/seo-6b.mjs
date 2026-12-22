#!/usr/bin/env node
// Phase 6B: indexing release gate, robots.txt, sitemap.xml and page metadata, through the built app on a
// DISPOSABLE database. Proves: everything stays noindex (and robots.txt disallows all) unless SITE_INDEXING=on on a
// production deployment; private, preview, confirmation/status and error pages stay noindex after the release;
// the sitemap lists canonical public pages and published articles only and follows publish/unpublish; titles,
// descriptions, canonicals and social tags are present and absolute. No provider is contacted.
// Usage: npm run build && npm run test:6b
import { createHarness, reporter } from './harness.mjs';

const SITE = 'https://joleneprins.com';
const PUBLIC = ['/', '/my-story', '/blog', '/coaching', '/media', '/contact'];
const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const anon = h.client('anon');
const noindex = (html) => /<meta name="robots" content="noindex"/.test(html);
const meta = (html, attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];
const canonical = (html) => html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const title = (html) => html.match(/<title>([^<]*)<\/title>/)?.[1];
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

async function closedEverywhere(label) {
  const pages = await Promise.all([...PUBLIC, '/blog/my-colleague-is-acting-strange'].map((p) => anon.req(p)));
  ok(`${label}: every public page and an article is noindex`, pages.every((r) => r.status === 200 && noindex(r.text)), pages.map((r) => r.status).join(','));
  const robots = await anon.req('/robots.txt');
  ok(`${label}: robots.txt disallows everything, no sitemap line`, robots.status === 200 && /^Disallow: \/$/m.test(robots.text) && !/Sitemap:/.test(robots.text), robots.text.trim().replace(/\n/g, ' | '));
}

try {
  await h.seed();
  const stories = [];
  const lengthNotes = []; // editorial, not a failure: search results show roughly 50–160 characters

  for (const [label, env] of [
    ['gate absent', { SITE_INDEXING: '' }],
    ['SITE_INDEXING=yes (only "on" opens it)', { SITE_INDEXING: 'yes' }],
    ['SITE_INDEXING=on on a Vercel PREVIEW', { SITE_INDEXING: 'on', VERCEL_ENV: 'preview' }],
    ['SITE_INDEXING=on on a Vercel DEVELOPMENT build', { SITE_INDEXING: 'on', VERCEL_ENV: 'development' }],
  ]) {
    step(`closed: ${label}`);
    await h.start(env);
    await closedEverywhere(label);
    const sm = await anon.req('/sitemap.xml');
    ok(`${label}: sitemap still served for checking, itself noindex`, sm.status === 200 && /noindex/.test(sm.headers.get('x-robots-tag') ?? ''));
    await h.stop();
  }

  step('open: SITE_INDEXING=on on the production deployment');
  await h.start({ SITE_INDEXING: 'on', VERCEL_ENV: 'production' });
  const index = (await anon.req('/search-index.json')).json;
  stories.push(...index.map((s) => s.slug));
  for (const p of [...PUBLIC, `/blog/${stories[0]}`]) {
    const r = await anon.req(p);
    const t = title(r.text), d = meta(r.text, 'name', 'description'), c = canonical(r.text);
    const want = p === '/' ? `${SITE}/` : `${SITE}${p}`;
    ok(`${p}: indexable, title, description, canonical`, r.status === 200 && !noindex(r.text) && !!t && t.length <= 70 && !!d && c === want, `title ${t?.length} ch · desc ${d?.length} ch · ${c}`);
    if (d && (d.length < 50 || d.length > 160)) lengthNotes.push(`${p} ${d.length} ch`);
    const og = meta(r.text, 'property', 'og:image');
    ok(`${p}: social tags (og:url = canonical, absolute image, card)`, meta(r.text, 'property', 'og:url') === c && meta(r.text, 'property', 'og:title') && meta(r.text, 'name', 'twitter:card') && (!og || og.startsWith(`${SITE}/`)), `og:image ${og ? og.replace(SITE, '') : 'none'} · card ${meta(r.text, 'name', 'twitter:card')}`);
  }
  const art = await anon.req(`/blog/${stories[0]}`);
  if (lengthNotes.length) console.log(`NOTE (editorial) meta descriptions outside ~50–160 characters: ${lengthNotes.join(', ')}`);
  ok('article: og:type article with an image', meta(art.text, 'property', 'og:type') === 'article' && !!meta(art.text, 'property', 'og:image'));
  ok('canonical ignores a trailing slash and query', canonical((await anon.req('/blog/?utm_source=x')).text) === `${SITE}/blog`);

  const robots = await anon.req('/robots.txt');
  ok('robots.txt open: private areas disallowed, sitemap on the canonical domain', robots.status === 200 && !/^Disallow: \/$/m.test(robots.text) && ['/studio', '/api/', '/newsletter/'].every((p) => robots.text.includes(`Disallow: ${p}`)) && robots.text.includes(`Sitemap: ${SITE}/sitemap.xml`), robots.text.trim().replace(/\n/g, ' | '));

  let sm = await anon.req('/sitemap.xml');
  let urls = locs(sm.text);
  const expected = [...PUBLIC.map((p) => (p === '/' ? `${SITE}/` : `${SITE}${p}`)), ...stories.map((s) => `${SITE}/blog/${s}`)];
  ok('sitemap: valid XML, exactly the public pages + every published article', sm.status === 200 && /application\/xml/.test(sm.headers.get('content-type') ?? '') && sm.text.startsWith('<?xml') && urls.length === expected.length && expected.every((u) => urls.includes(u)), `${urls.length} URLs (${stories.length} articles)`);
  ok('sitemap: no duplicates, no private or trailing-slash URLs', new Set(urls).size === urls.length && !urls.some((u) => /\/(studio|api|newsletter|m)\b/.test(u) || (u !== `${SITE}/` && u.endsWith('/'))));
  const sample = await Promise.all(urls.slice(0, 8).map((u) => anon.req(new URL(u).pathname)));
  ok('every sampled sitemap URL answers 200 with itself as canonical', sample.every((r, i) => r.status === 200 && canonical(r.text) === urls[i]));

  step('kept out of search after the release');
  const nf = await anon.req('/no-such-page');
  ok('unknown page: 404 + noindex', nf.status === 404 && noindex(nf.text));
  const nfa = await anon.req('/blog/no-such-article');
  ok('unknown article: 404 + noindex', nfa.status === 404 && noindex(nfa.text));
  for (const p of ['/newsletter/confirm', '/newsletter/status?state=invalid']) {
    const r = await anon.req(p);
    ok(`${p}: noindex`, noindex(r.text) || /noindex/.test(r.headers.get('x-robots-tag') ?? ''), `${r.status}`);
  }
  const login = await anon.req('/studio/login');
  ok('Studio sign-in: noindex', /noindex/.test(login.headers.get('x-robots-tag') ?? '') || /content="noindex/.test(login.text));
  const owner = h.client('owner'); await owner.signIn();
  const pv = await owner.req(`/studio/stories/eavesdropping/preview`);
  ok('owner draft preview: noindex', pv.status === 200 && noindex(pv.text), `${pv.status}`);
  const pagePv = await owner.req('/studio/preview/page/coaching');
  ok('owner page preview: noindex', pagePv.status === 200 && (noindex(pagePv.text) || /noindex/.test(pagePv.headers.get('x-robots-tag') ?? '')), `${pagePv.status}`);

  step('sitemap follows publish / unpublish');
  const id = 'my-colleague-is-acting-strange';
  let r = await owner.req(`/api/studio/stories/${id}/unpublish`, { method: 'POST', json: {} });
  ok('unpublish a story', r.status === 200);
  urls = locs((await anon.req('/sitemap.xml')).text);
  const gone = await anon.req(`/blog/${id}`);
  ok('unpublished: out of the sitemap, article 404 + noindex', !urls.includes(`${SITE}/blog/${id}`) && urls.length === expected.length - 1 && gone.status === 404 && noindex(gone.text));
  const doc = (await owner.req(`/api/studio/stories/${id}`)).json;
  r = await owner.req(`/api/studio/stories/${id}/publish`, { method: 'POST', json: { version: doc.version } });
  urls = locs((await anon.req('/sitemap.xml')).text);
  ok('republished: back in the sitemap', r.status === 200 && urls.includes(`${SITE}/blog/${id}`) && urls.length === expected.length);
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await h.stop();
  h.cleanup(process.argv.includes('--keep'));
}
process.exit(R.finish() ? 1 : 0);
