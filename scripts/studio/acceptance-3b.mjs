#!/usr/bin/env node
// Milestone 3B acceptance through the built server on a DISPOSABLE store (PGlite + temp media folder):
// owner walkthrough (homepage image, coaching tile, gallery order, media entry, new blog from Word, AI accept and
// discard), draft privacy, freshness, credits, media library rules, logged-out access, stale saves, restart.
// Usage: npm run build && npm run test:3b
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { createHarness, reporter } from './harness.mjs';

const h = await createHarness({ extraEnv: { AI_PROVIDER: 'test' } });
const R = reporter(); const { step, ok } = R;
const owner = h.client('owner'), anon = h.client('anon'), other = h.client('other');
const tag = Math.random().toString(36).slice(2, 8);
const photo = (w, hgt, color) => sharp({ create: { width: w, height: hgt, channels: 3, background: color } })
  .composite([{ input: Buffer.from(`<svg width="${w}" height="${hgt}"><circle cx="${w * 0.7}" cy="${hgt * 0.35}" r="${Math.min(w, hgt) / 5}" fill="#203040"/></svg>`) }]).jpeg({ quality: 88 }).toBuffer();
const upload = async (buf, name, fields = {}) => { const fd = new FormData(); fd.append('file', new Blob([buf], { type: 'image/jpeg' }), name); for (const [k, v] of Object.entries(fields)) fd.append(k, v); return owner.req('/api/studio/images', { method: 'POST', multipart: fd }); };
const page = (p) => anon.req(p);
const order = (html) => [...html.matchAll(/data-pair="([a-z0-9-]+)"/g)].map((m) => m[1]);

try {
  step('1 · baseline');
  const seeded = await h.seed();
  ok('seed', seeded.docs.length === 250);
  await h.start();
  for (const p of ['/', '/my-story', '/blog', '/coaching', '/contact', '/media', '/blog/my-colleague-is-acting-strange', '/search-index.json']) ok(`public ${p} → 200`, (await page(p)).status === 200);
  ok('unknown page → 404', (await page('/nope')).status === 404);
  const coachJson = JSON.parse(readFileSync('src/content/pages/coaching.json', 'utf8'));
  const contactJson = JSON.parse(readFileSync('src/content/pages/contact.json', 'utf8'));
  const coachHtml = (await page('/coaching')).text, contactHtml = (await page('/contact')).text;
  ok('coaching renders every tile from the database', coachJson.tiles.every((t) => coachHtml.includes(t.title.replace(/&/g, '&amp;'))));
  ok('contact renders every option email', contactJson.options.every((o) => contactHtml.includes(o.email)));
  const homeBefore = (await page('/')).text;
  const pairsBefore = order(homeBefore);
  ok('home shows the 22 gallery pairs in order', pairsBefore.length === 22);

  step('2 · owner access to every new surface');
  for (const p of ['/studio', '/studio/pages', '/studio/pages/home', '/studio/site', '/studio/site/settings', '/studio/gallery', '/studio/press', '/studio/images', '/studio/images/home-quote', '/studio/preview/page/home'])
    ok(`logged out ${p} → sign-in`, (await anon.req(p)).status === 303);
  for (const [m, p] of [['GET', '/api/studio/docs/page/home'], ['PUT', '/api/studio/docs/page/home'], ['POST', '/api/studio/docs/page/home/publish'], ['GET', '/api/studio/collections/gallery_pair'], ['PUT', '/api/studio/collections/gallery_pair'],
    ['POST', '/api/studio/collections/gallery_pair/publish'], ['GET', '/api/studio/images'], ['POST', '/api/studio/images'], ['PUT', '/api/studio/images/home-quote'], ['DELETE', '/api/studio/images/home-quote'], ['POST', '/api/studio/ai']])
    ok(`logged out ${m} ${p} → 401`, (await anon.req(p, { method: m, json: m === 'GET' || m === 'DELETE' ? undefined : {} })).status === 401);
  await owner.signIn(); await other.signIn();
  for (const p of ['/studio', '/studio/pages', '/studio/pages/coaching', '/studio/site/settings', '/studio/site/author', '/studio/gallery', '/studio/press', '/studio/images', '/studio/images/home-quote', '/studio/stories/new']) {
    const r = await owner.req(p); ok(`owner ${p} → 200, private`, r.status === 200 && /no-store/.test(r.headers.get('cache-control') ?? ''), String(r.status));
  }

  step('3 · replace a homepage image (upload → draft → publish)');
  let r = await upload(await photo(2400, 1600, { r: 90, g: 140, b: 170 }), `quote-${tag}.jpg`, { alt: '' });
  ok('upload accepted', r.status === 201, JSON.stringify(r.json).slice(0, 120));
  const img = r.json.doc;
  const imgUrl = img.draft.sources.webp.at(-1)[1];
  ok('variants: AVIF/WebP ladder + JPEG, content-hashed /m/ URLs', img.draft.sources.webp.length >= 3 && img.draft.sources.jpg.length === 1 && /\/m\/upload-[a-z0-9-]+\/upload-.*\.[0-9a-f]{8}\.webp$/.test(imgUrl));
  ok('new upload is private', (await anon.req(imgUrl)).status === 404 && (await owner.req(imgUrl)).status === 200);
  let home = (await owner.req('/api/studio/docs/page/home')).json.doc;
  const homeEdit = structuredClone(home.draft); homeEdit.quote.image = img.id;
  r = await owner.req('/api/studio/docs/page/home', { method: 'PUT', json: { version: home.version, data: homeEdit } });
  ok('save the home draft with the new image', r.status === 200); home = r.json.doc;
  ok('hidden fields preserved (hero video, overlay)', home.draft.hero.video === 'home-hero-windmill-framed' && home.draft.hero.overlay === 'home-hero-gateway');
  ok('public home unchanged while draft', !(await page('/')).text.includes(img.id));
  ok('owner preview shows the new image', (await owner.req('/studio/preview/page/home')).text.includes(img.id));
  r = await owner.req('/api/studio/docs/page/home/publish', { method: 'POST', json: { version: home.version } });
  ok('publish blocked: the new image has no alt text', r.status === 422 && /alt text/.test(r.json.error), r.json?.error);
  let meta = (await owner.req(`/api/studio/images/${img.id}`)).json.doc;
  r = await owner.req(`/api/studio/images/${img.id}`, { method: 'PUT', json: { version: meta.version, alt: 'Rain over a canal', credit: `Photo ${tag}`, focus: { x: 70, y: 35 } } });
  ok('alt text, credit and focus point saved', r.status === 200 && r.json.doc.draft.focus.x === 70);
  r = await owner.req('/api/studio/docs/page/home/publish', { method: 'POST', json: { version: home.version } });
  ok('publish the home page', r.status === 200 && r.json.live.failed.length === 0, JSON.stringify(r.json).slice(0, 160));
  const homeNow = (await page('/')).text;
  ok('public home shows the new image with its focus point', homeNow.includes(img.id) && homeNow.includes('object-position:70% 35%'));
  const f = await anon.req(imgUrl);
  ok('image went live with the page (public, immutable cache)', f.status === 200 && /immutable/.test(f.headers.get('cache-control') ?? ''));

  step('4 · update a Coaching tile');
  let coach = (await owner.req('/api/studio/docs/page/coaching')).json.doc;
  const ce = structuredClone(coach.draft);
  const oldTitle = ce.tiles[1].title;
  ce.tiles[1].title = `Teams ${tag}`; ce.tiles[1].intro[0] = `Tile intro ${tag}.`; ce.tiles[1].more = [...ce.tiles[1].more, { type: 'paragraph', text: `More text ${tag}.` }];
  r = await owner.req('/api/studio/docs/page/coaching', { method: 'PUT', json: { version: coach.version, data: ce } }); coach = r.json.doc;
  ok('save tile', r.status === 200 && coach.draft.tiles[1].id === coachJson.tiles[1].id && coach.draft.tiles[1].cta.href === coachJson.tiles[1].cta.href);
  ok('public coaching unchanged before publish', (await page('/coaching')).text.includes(oldTitle.replace(/&/g, '&amp;')));
  r = await owner.req('/api/studio/docs/page/coaching/publish', { method: 'POST', json: { version: coach.version } });
  const coachNow = (await page('/coaching')).text;
  ok('published tile title, intro and expanded text', r.status === 200 && coachNow.includes(`Teams ${tag}`) && coachNow.includes(`Tile intro ${tag}.`) && coachNow.includes(`More text ${tag}.`));
  const fixed = structuredClone(coach.draft); fixed.tiles.pop();
  ok('tiles list keeps exactly 3 (removing one → 422)', (await owner.req('/api/studio/docs/page/coaching', { method: 'PUT', json: { version: coach.version, data: fixed } })).status === 422);

  step('5 · reorder the gallery');
  let gal = (await owner.req('/api/studio/collections/gallery_pair')).json.docs;
  const moved = gal[2].id;
  const items = gal.map((d) => ({ id: d.id, version: d.version, data: d.draft }));
  items.unshift(items.splice(2, 1)[0]);
  r = await owner.req('/api/studio/collections/gallery_pair', { method: 'PUT', json: { items } });
  ok('save new order', r.status === 200 && r.json.docs[0].id === moved);
  ok('public order unchanged before publish', order((await page('/')).text)[0] === pairsBefore[0]);
  gal = r.json.docs;
  r = await owner.req('/api/studio/collections/gallery_pair/publish', { method: 'POST', json: { items: gal.map((d) => ({ id: d.id, version: d.version })) } });
  const after = order((await page('/')).text);
  ok('published order: moved pair first, others shifted', r.status === 200 && after[0] === moved && after.length === 22 && after[1] === pairsBefore[0]);
  const credits = JSON.parse(readFileSync('src/content/assets/assets.json', 'utf8')).filter((a) => a.id.startsWith('gallery-') && a.credit).slice(0, 3);
  const homeHtml = (await page('/')).text;
  ok('image credits retained after reordering', credits.every((a) => homeHtml.includes(a.credit.replace(/&/g, '&amp;'))), credits.map((a) => a.credit).join(' / '));
  gal = r.json.docs;
  const hide = gal.map((d, i) => ({ id: d.id, version: d.version, data: { ...d.draft, status: i === 1 ? 'draft' : d.draft.status } }));
  r = await owner.req('/api/studio/collections/gallery_pair', { method: 'PUT', json: { items: hide } });
  r = await owner.req('/api/studio/collections/gallery_pair/publish', { method: 'POST', json: { items: r.json.docs.map((d) => ({ id: d.id, version: d.version })) } });
  ok('hiding a pair takes it off the site', r.status === 200 && order((await page('/')).text).length === 21);
  const sq = await upload(await photo(1200, 1200, { r: 200, g: 180, b: 120 }), `square-${tag}.jpg`, { alt: 'Square test' });
  gal = r.json.docs;
  const bad = gal.map((d) => ({ id: d.id, version: d.version, data: d.draft })); bad[0].data = { ...bad[0].data, netherlands: sq.json.doc.id };
  r = await owner.req('/api/studio/collections/gallery_pair', { method: 'PUT', json: { items: bad } });
  r = await owner.req('/api/studio/collections/gallery_pair/publish', { method: 'POST', json: { items: r.json.docs.map((d) => ({ id: d.id, version: d.version })) } });
  ok('pair with mismatched photo shapes can’t be published', r.status === 422 && /shapes/.test(JSON.stringify(r.json.fields)));
  const ia = (await owner.req(`/api/studio/images/${bad[0].data.india}`)).json.doc.draft;
  const matched = await upload(await photo(1200, 1200, { r: 200, g: 180, b: 120 }), `matched-${tag}.jpg`, { alt: 'Matched test', aspect: `${ia.width}:${ia.height}` });
  ok('“match the shape” crops the upload to the partner photo', Math.abs(matched.json.doc.draft.width / matched.json.doc.draft.height - ia.width / ia.height) < 0.02);
  gal = (await owner.req('/api/studio/collections/gallery_pair')).json.docs;
  const fixedPair = gal.map((d) => ({ id: d.id, version: d.version, data: d.draft })); fixedPair[0].data = { ...fixedPair[0].data, netherlands: matched.json.doc.id };
  r = await owner.req('/api/studio/collections/gallery_pair', { method: 'PUT', json: { items: fixedPair } });
  r = await owner.req('/api/studio/collections/gallery_pair/publish', { method: 'POST', json: { items: r.json.docs.map((d) => ({ id: d.id, version: d.version })) } });
  ok('paired gallery image replaced and published', r.status === 200 && (await page('/')).text.includes(matched.json.doc.id));

  step('6 · edit a Media entry');
  let press = (await owner.req('/api/studio/collections/media_entry')).json.docs;
  const target = press.find((d) => d.isPublished);
  const pe = press.map((d) => ({ id: d.id, version: d.version, data: d.id === target.id ? { ...d.draft, title: `Updated title ${tag}`, issue: { title: `Issue ${tag}`, url: 'https://example.com/issue' } } : d.draft }));
  r = await owner.req('/api/studio/collections/media_entry', { method: 'PUT', json: { items: pe } });
  ok('save entry', r.status === 200);
  ok('public media unchanged before publish', !(await page('/media')).text.includes(`Updated title ${tag}`));
  r = await owner.req('/api/studio/collections/media_entry/publish', { method: 'POST', json: { items: r.json.docs.map((d) => ({ id: d.id, version: d.version })) } });
  const mediaNow = (await page('/media')).text;
  ok('published title and issue link', r.status === 200 && mediaNow.includes(`Updated title ${tag}`) && mediaNow.includes('https://example.com/issue'));
  ok('the 2 held entries stay off the page', !mediaNow.includes('Alfrik') && !/India Insight/.test(mediaNow));

  step('7 · publish a new blog (imported from Word)');
  const fd = new FormData(); fd.append('file', new Blob([readFileSync('scripts/studio/fixtures/import-test.docx')]), 'Monsoon.docx'); fd.append('collection', 'beyond-two-worlds');
  r = await owner.req('/api/studio/stories/import', { method: 'POST', multipart: fd });
  const sid = r.location?.match(/\/studio\/stories\/([a-z0-9-]+)/)?.[1];
  ok('Word file → private draft', r.status === 303 && !!sid, r.location);
  let story = (await owner.req(`/api/studio/stories/${sid}`)).json;
  ok('title, heading and pull quote recognised', story.draft.title === 'Monsoon notes from Amsterdam' && story.draft.body.some((b) => b.type === 'heading' && b.text === 'Two kinds of rain') && story.draft.body.some((b) => b.type === 'quote'));
  ok('draft not public', (await page(`/blog/${sid}`)).status === 404 && !(await page('/search-index.json')).text.includes('saffron-lantern'));
  const pairImgs = [img.id, matched.json.doc.id];
  r = await owner.req(`/api/studio/stories/${sid}`, { method: 'PUT', json: { version: story.version, story: { ...story.draft, excerpt: 'Rain in two cities.', mainImage: img.id, body: [...story.draft.body, { type: 'figure', layout: 'pair', images: pairImgs }] } } });
  ok('add main image and a photo pair', r.status === 200);
  r = await owner.req(`/api/studio/stories/${sid}/publish`, { method: 'POST', json: { version: r.json.doc.version } });
  const art = (await page(`/blog/${sid}`)).text;
  ok('published: article, pair figure with credits', r.status === 200 && art.includes('saffron-lantern') && art.includes('block-figure--pair') && art.includes(`Photo ${tag}`));
  ok('in search and on the blog listing', (await page('/search-index.json')).text.includes('saffron-lantern') && (await page('/blog')).text.includes(`data-story-id="${sid}"`));

  step('8 · AI suggestions (labelled test adapter)');
  let ms = (await owner.req('/api/studio/docs/page/my-story')).json.doc;
  const original = ms.draft.paragraphs[0];
  r = await owner.req('/api/studio/ai', { method: 'POST', json: { kind: 'page', id: 'my-story', field: 'Paragraph 1', text: original, instruction: 'Shorten this' } });
  ok('suggestion returned and labelled', r.status === 200 && r.json.provider === 'test' && r.json.text.length < original.length);
  const accepted = r.json.text;
  ok('asking for a suggestion changes nothing', (await owner.req('/api/studio/docs/page/my-story')).json.doc.version === ms.version);
  const mse = structuredClone(ms.draft); mse.paragraphs[0] = accepted;
  r = await owner.req('/api/studio/docs/page/my-story', { method: 'PUT', json: { version: ms.version, data: mse } }); ms = r.json.doc;
  r = await owner.req('/api/studio/docs/page/my-story/publish', { method: 'POST', json: { version: ms.version } });
  const myStory = (await page('/my-story')).text;
  ok('accepted suggestion published', r.status === 200 && myStory.includes(accepted.slice(0, 40).replace(/&/g, '&amp;').replace(/'/g, '&#39;')) || myStory.includes(accepted.slice(0, 30)));
  r = await owner.req('/api/studio/ai', { method: 'POST', json: { kind: 'page', id: 'contact', field: 'Intro', text: contactJson.intro[0], instruction: 'Make it warmer' } });
  ok('second suggestion discarded: contact draft untouched', r.status === 200 && (await owner.req('/api/studio/docs/page/contact')).json.doc.draft.intro[0] === contactJson.intro[0]);
  r = await owner.req('/api/studio/ai', { method: 'POST', json: { kind: 'page', id: 'x', field: 'x', text: 'Short first sentence. Second sentence links to https://joleneprins.com/coaching for details.', instruction: 'Shorten this' } });
  ok('a suggestion that drops a link is refused', r.status === 502 && /dropped/.test(r.json.error), r.json?.error);
  ok('empty instruction rejected', (await owner.req('/api/studio/ai', { method: 'POST', json: { text: 'x', instruction: '' } })).status === 400);

  step('9 · navigation, footer and author bio');
  let set = (await owner.req('/api/studio/docs/settings/settings')).json.doc;
  const se = structuredClone(set.draft); se.nav[0].label = `Story ${tag}`; se.nav.push(se.nav.shift()); se.footer.headline = `Say hello ${tag}`;
  r = await owner.req('/api/studio/docs/settings/settings', { method: 'PUT', json: { version: set.version, data: se } }); set = r.json.doc;
  ok('brand and site URL preserved', set.draft.brand.name === 'Jolene Prins' && set.draft.siteUrl === 'https://joleneprins.com' && set.draft.collections[0].key === 'beyond-two-worlds');
  r = await owner.req('/api/studio/docs/settings/settings/publish', { method: 'POST', json: { version: set.version } });
  const nav = (await page('/contact')).text;
  ok('menu and footer updated on every page', r.status === 200 && nav.includes(`Story ${tag}`) && nav.includes(`Say hello ${tag}`) && nav.indexOf('>Blog<') < nav.indexOf(`Story ${tag}`));
  let au = (await owner.req('/api/studio/docs/author/jolene-prins')).json.doc;
  const ae = structuredClone(au.draft); ae.bio[0] = `Bio ${tag}.`;
  r = await owner.req('/api/studio/docs/author/jolene-prins', { method: 'PUT', json: { version: au.version, data: ae } }); au = r.json.doc;
  r = await owner.req('/api/studio/docs/author/jolene-prins/publish', { method: 'POST', json: { version: au.version } });
  ok('author bio updated on articles', r.status === 200 && (await page('/blog/my-colleague-is-acting-strange')).text.includes(`Bio ${tag}.`));

  step('10 · stale saves, invalid input, media rules');
  let ct = (await owner.req('/api/studio/docs/page/contact')).json.doc;
  const a1 = await owner.req('/api/studio/docs/page/contact', { method: 'PUT', json: { version: ct.version, data: ct.draft } });
  const a2 = await other.req('/api/studio/docs/page/contact', { method: 'PUT', json: { version: ct.version, data: ct.draft } });
  ok('two saves from the same version: second → 409', a1.status === 200 && a2.status === 409);
  ct = a1.json.doc;
  const badEmail = structuredClone(ct.draft); badEmail.options[0].email = 'not-an-email';
  r = await owner.req('/api/studio/docs/page/contact', { method: 'PUT', json: { version: ct.version, data: badEmail } });
  ok('invalid email: saved as draft but flagged', r.status === 200 && Object.keys(r.json.issues).length > 0);
  r = await owner.req('/api/studio/docs/page/contact/publish', { method: 'POST', json: { version: r.json.doc.version } });
  ok('… and publishing is refused', r.status === 422 && !(await page('/contact')).text.includes('not-an-email'));
  ok('unknown image refused', (await owner.req('/api/studio/docs/page/home', { method: 'PUT', json: { version: (await owner.req('/api/studio/docs/page/home')).json.doc.version, data: { ...homeEdit, quote: { ...homeEdit.quote, image: 'no-such-image' } } } })).status === 422);
  ok('wrong type refused', (await owner.req('/api/studio/docs/page/home', { method: 'PUT', json: { version: 1, data: { hero: { headline: 42 } } } })).status === 422);
  ok('not an image → 422', (await upload(Buffer.from('plain text pretending to be a photo'), 'fake.jpg', { alt: 'x' })).status === 422);
  ok('too small → 422', (await upload(await photo(300, 200, { r: 1, g: 2, b: 3 }), 'tiny.jpg', { alt: 'x' })).status === 422);
  const beforeReplace = (await owner.req(`/api/studio/images/${img.id}`)).json.doc;
  const rf = new FormData(); rf.append('file', new Blob([Buffer.from('broken')], { type: 'image/jpeg' }), 'broken.jpg'); rf.append('version', String(beforeReplace.version));
  r = await owner.req(`/api/studio/images/${img.id}/replace`, { method: 'POST', multipart: rf });
  const afterReplace = (await owner.req(`/api/studio/images/${img.id}`)).json.doc;
  ok('failed replacement leaves the original in place', r.status === 422 && afterReplace.version === beforeReplace.version && afterReplace.draft.src === beforeReplace.draft.src);
  r = await owner.req(`/api/studio/images/${img.id}`, { method: 'DELETE' });
  ok('deleting an image used on the live site is refused (with where-used)', r.status === 409 && r.json.usage.some((u) => u.live));
  const spare = await upload(await photo(1000, 800, { r: 10, g: 200, b: 90 }), `spare-${tag}.jpg`, { alt: 'Spare' });
  r = await owner.req(`/api/studio/images/${spare.json.doc.id}`, { method: 'DELETE' });
  ok('unused upload can be deleted (files gone)', r.status === 200 && (await owner.req(spare.json.doc.draft.src)).status === 404);

  step('11 · restart');
  await h.stop(); await h.start();
  ok('published edits persist', (await page('/')).text.includes(img.id) && (await page('/coaching')).text.includes(`Teams ${tag}`) && (await page(`/blog/${sid}`)).status === 200);
  ok('uploaded files still served', (await anon.req(imgUrl)).status === 200);
  ok('session still valid', (await owner.req('/studio')).status === 200);
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await h.stop();
  h.cleanup(process.argv.includes('--keep'));
}
process.exit(R.finish() ? 1 : 0);
