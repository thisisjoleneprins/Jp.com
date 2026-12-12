// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// Public pages stay prerendered except the ones that show stories (home, blog, articles, search index):
// those render on request from the database and, on Vercel, are cached with ISR and refreshed on publish.
// The Studio (/studio, /api/studio) and the newsletter confirmation/status pages (/newsletter/…) are never cached. Locally the same code runs on a standalone Node server.
const onVercel = !!process.env.VERCEL;
if (onVercel) {
  for (const key of ['DATABASE_URL', 'ISR_BYPASS_TOKEN']) {
    if (!process.env[key]) throw new Error(`${key} is not set. Add it in Vercel → Settings → Environment Variables (README → Studio).`);
  }
  if ((process.env.ISR_BYPASS_TOKEN ?? '').length < 32) throw new Error('ISR_BYPASS_TOKEN must be at least 32 characters.');
}

export default defineConfig({
  site: 'https://joleneprins.com',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  adapter: onVercel
    ? vercel({ isr: { bypassToken: process.env.ISR_BYPASS_TOKEN, expiration: 600, exclude: [/^\/studio/, /^\/api\//, /^\/m\//, /^\/newsletter(\/|$)/] }, maxDuration: 60 })
    : node({ mode: 'standalone' }),
  security: {
    checkOrigin: true,
    // Hosts whose Host header Astro trusts when building request URLs (needed for same-origin checks on writes).
    // Add any new custom domain here before pointing it at the site.
    allowedDomains: [
      { hostname: 'joleneprins.com' }, { hostname: 'www.joleneprins.com' }, { hostname: '*.vercel.app' },
      { hostname: 'localhost' }, { hostname: '127.0.0.1' },
    ],
  },
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      STUDIO_OWNER_EMAIL: envField.string({ context: 'server', access: 'secret', optional: true }),
      STUDIO_OWNER_PASSWORD_HASH: envField.string({ context: 'server', access: 'secret', optional: true }),
      ISR_BYPASS_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      BLOB_READ_WRITE_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      ANTHROPIC_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      AI_PROVIDER: envField.string({ context: 'server', access: 'secret', optional: true }),
      AI_MODEL: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Indexing release gate (6B): "on" in Vercel Production only, at the approved release. See src/lib/server/indexing.ts.
      SITE_INDEXING: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Coaching bookings (Phase 4): read at request time; not secrets, but kept out of the client bundle and the Studio.
      BOOKING_ENABLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      BOOKING_EVENT_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Newsletter (Phase 5): server-only, read at request time. See .env.example and README → Newsletter.
      NEWSLETTER_SIGNUP_ENABLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_CAMPAIGNS_ENABLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_PROVIDER: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_FROM: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_REPLY_TO: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_SEGMENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_TOPIC_BEYOND_TWO_WORLDS: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_TOPIC_BEYOND_THE_WORK: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_SITE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_RECIPIENT_ALLOWLIST: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_ALLOW_ALL_RECIPIENTS: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_TEST_RECIPIENTS: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_FAKE_DIR: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_SENDER_DETAILS: envField.string({ context: 'server', access: 'secret', optional: true }),
      NEWSLETTER_PREVIEW_SCHEDULING: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  vite: { ssr: { external: ['@electric-sql/pglite'] } },
});
