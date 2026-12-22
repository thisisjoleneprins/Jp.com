#!/usr/bin/env node
// Phase 4A: Coaching booking integration, server side, through the built app on a DISPOSABLE database.
// Every configuration state (absent, off, missing, invalid, valid) + CTA routing with published content and
// private previews + no scheduler code on other pages. No real calendar is contacted (the test event URL is never
// fetched). Browser behaviour (activation, blocked script, phone) is covered by the browser walkthrough.
// Usage: npm run build && npm run test:4a
import { createHarness, reporter } from './harness.mjs';

const TEST_EVENT = 'https://calendly.com/jp-test-account/intro-30';
const h = await createHarness();
const R = reporter(); const { step, ok } = R;
const anon = h.client('anon');
const hrefs = (html) => Object.fromEntries([...html.matchAll(/<article[^>]*id="([a-z-]+)"[\s\S]*?class="btn tile__cta" href="([^"]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], { href: m[2], label: m[3] }]));
const closing = (html) => html.match(/coach-closing[\s\S]*?<a class="btn" href="([^"]+)"/)?.[1];
// Scheduler code = a Calendly URL or a script/iframe pointing at it (the stylesheet may mention class names only).
const scheduler = (html) => /https?:\/\/[^"'\s)]*calendly/i.test(html) || /<(script|iframe|link)[^>]+calendly/i.test(html);
const PAGES = ['/', '/my-story', '/blog', '/blog/my-colleague-is-acting-strange', '/contact', '/media', '/search-index.json'];

try {
  await h.seed();
  const states = [
    ['absent', {}],
    ['off (valid URL, BOOKING_ENABLED=false)', { BOOKING_ENABLED: 'false', BOOKING_EVENT_URL: TEST_EVENT }],
    ['on but no URL', { BOOKING_ENABLED: 'true' }],
    ['invalid: http', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'http://calendly.com/jp-test-account/intro-30' }],
    ['invalid: other host', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://calendly.com.evil.example/jp/intro' }],
    ['invalid: account page, not one event', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://calendly.com/jp-test-account' }],
    ['invalid: query string', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: `${TEST_EVENT}?month=2026-12` }],
    ['invalid: one-off link', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://calendly.com/d/abc-123/intro' }],
    ['invalid: script injection', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://calendly.com/jp/"><script>alert(1)</script>' }],
    ['invalid: Cal.com app page', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://cal.com/apps/apple-calendar' }],
    ['invalid: Cal.com subdomain', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://app.cal.com/jolene/intro' }],
    ['invalid: Cal.com with query', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://cal.com/jolene/intro?date=2026-12-14' }],
    ['invalid: Cal.com profile only', { BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: 'https://cal.com/jolene' }],
  ];
  for (const [name, env] of states) {
    step(`config ${name}`);
    await h.start(env);
    const coach = await anon.req('/coaching');
    const t = hrefs(coach.text);
    ok('Coaching renders', coach.status === 200 && Object.keys(t).length === 3);
    ok('no booking section, no scheduler URL or script', !coach.text.includes('id="book"') && !scheduler(coach.text));
    ok('intake CTAs → /contact#coaching, organisations → its enquiry', t.individuals?.href === '/contact#coaching' && t.artists?.href === '/contact#coaching' && closing(coach.text) === '/contact#coaching' && t.organisations?.href === '/contact#organisations');
    const contact = await anon.req('/contact');
    ok('Contact renders with the coaching enquiry', contact.status === 200 && contact.text.includes('id="coaching"') && contact.text.includes('coaching@joleneprins.com'));
    await h.stop();
  }

  step('config valid test event');
  await h.start({ BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: `${TEST_EVENT}/` });
  let coach = await anon.req('/coaching');
  let t = hrefs(coach.text);
  ok('booking section rendered once', (coach.text.match(/id="book"/g) ?? []).length === 1 && coach.text.includes('data-booking="enabled"'));
  ok('default intake CTAs → #book', t.individuals.href === '#book' && t.artists.href === '#book' && closing(coach.text) === '#book');
  ok('organisations CTA keeps its enquiry', t.organisations.href === '/contact#organisations');
  ok('Studio-written labels kept', t.individuals.label.includes('Plan a free introductory conversation'));
  ok('hosted booking link = the configured event (normalised)', coach.text.includes(`href="${TEST_EVENT}" target="_blank" rel="noopener"`));
  ok('enquiry link to /contact#coaching kept in the section', /booking__enquiry[\s\S]*?href="\/contact#coaching"/.test(coach.text));
  ok('no scheduler script tag on page load', !/<script[^>]+calendly/i.test(coach.text) && !/<link[^>]+calendly/i.test(coach.text));
  ok('no premature confirmation wording', !/booking (is )?confirmed|you(’|')re booked|booking complete/i.test(coach.text));
  for (const p of PAGES) { const r = await anon.req(p); ok(`${p} → 200, no scheduler`, r.status === 200 && !scheduler(r.text) && !r.text.includes('id="book"')); }
  ok('My Story keeps /contact#coaching', (await anon.req('/my-story')).text.includes('href="/contact#coaching"'));
  const search = await anon.req('/search-index.json');
  ok('search index intact (28 stories)', search.json?.length === 28);

  step('Studio: published content and private previews');
  const owner = h.client('owner'); await owner.signIn();
  const editor = await owner.req('/studio/pages/coaching');
  ok('Coaching editor shows the booking status (read-only)', editor.text.includes('Online booking: on (Calendly)'));
  const pv = await owner.req('/studio/preview/page/coaching');
  const pvChecks = { placeholder: pv.text.includes('data-booking="preview"'), noButton: !pv.text.includes('class="btn booking__open"'), noScriptAttr: !pv.text.includes('data-script='), noScriptTag: !/<(script|iframe)[^>]+calendly/i.test(pv.text) };
  ok('preview shows a safe placeholder: no button, no script', Object.values(pvChecks).every(Boolean), JSON.stringify(pvChecks));
  ok('preview hosted URL shown as text, not a link', !pv.text.includes(`href="${TEST_EVENT}"`));
  let doc = (await owner.req('/api/studio/docs/page/coaching')).json.doc;
  const d = structuredClone(doc.draft);
  d.tiles.find((x) => x.id === 'individuals').cta = { label: 'Read my story first', href: '/my-story' };
  d.tiles.find((x) => x.id === 'artists').cta.label = 'Book a chat';
  let r = await owner.req('/api/studio/docs/page/coaching', { method: 'PUT', json: { version: doc.version, data: d } });
  ok('save edited CTAs', r.status === 200); doc = r.json.doc;
  const pv2 = hrefs((await owner.req('/studio/preview/page/coaching')).text);
  ok('preview: custom destination kept, edited label on the booking route', pv2.individuals.href === '/my-story' && pv2.artists.href === '#book' && pv2.artists.label === 'Book a chat');
  ok('public page unchanged before publish', hrefs((await anon.req('/coaching')).text).artists.label.includes('Plan a free'));
  r = await owner.req('/api/studio/docs/page/coaching/publish', { method: 'POST', json: { version: doc.version } });
  t = hrefs((await anon.req('/coaching')).text);
  ok('published: custom destination kept, edited label routed to booking, organisations unchanged', r.status === 200 && t.individuals.href === '/my-story' && t.individuals.label === 'Read my story first' && t.artists.href === '#book' && t.artists.label === 'Book a chat' && t.organisations.href === '/contact#organisations');
  await h.stop();

  step('Cal.com event (Apple Calendar route)');
  for (const [label, url, link] of [['personal event', 'https://cal.com/jp-test-account/intro-30', 'jp-test-account/intro-30'], ['team event', 'https://cal.com/team/jp-coaching/intro-30', 'team/jp-coaching/intro-30']]) {
    await h.start({ BOOKING_ENABLED: 'true', BOOKING_EVENT_URL: url });
    const c = await anon.req('/coaching'); const ct = hrefs(c.text);
    ok(`${label}: booking on with Cal.com`, c.text.includes('data-provider="calcom"') && c.text.includes(`data-cal-link="${link}"`) && c.text.includes('Open the booking page on Cal.com') && c.text.includes('https://cal.com/privacy'));
    ok(`${label}: same routing (intake → #book, organisations kept)`, ct.artists.href === '#book' && closing(c.text) === '#book' && ct.organisations.href === '/contact#organisations');
    ok(`${label}: no scheduler script tag on page load`, !/<(script|iframe|link)[^>]+cal\.com/i.test(c.text));
    for (const p of ['/', '/blog', '/contact']) { const r = await anon.req(p); ok(`${label}: ${p} has no scheduler`, r.status === 200 && !/https?:\/\/[^"'\s)]*cal\.com/i.test(r.text) && !r.text.includes('id="book"')); }
    const o = h.client('o'); await o.signIn();
    ok(`${label}: Studio shows “on (Cal.com)”`, (await o.req('/studio/pages/coaching')).text.includes('Online booking: on (Cal.com)'));
    ok(`${label}: preview stays a placeholder`, (await o.req('/studio/preview/page/coaching')).text.includes('data-booking="preview"'));
    await h.stop();
  }

  step('rollback: turning booking off restores contact CTAs (with the edited content)');
  await h.start({ BOOKING_ENABLED: 'false', BOOKING_EVENT_URL: TEST_EVENT });
  coach = await anon.req('/coaching'); t = hrefs(coach.text);
  ok('off again: no section, artists → /contact#coaching, custom kept', !coach.text.includes('id="book"') && t.artists.href === '/contact#coaching' && t.individuals.href === '/my-story' && closing(coach.text) === '/contact#coaching');
} catch (err) {
  ok('unexpected error', false, err.stack);
} finally {
  await h.stop();
  h.cleanup(process.argv.includes('--keep'));
}
process.exit(R.finish() ? 1 : 0);
