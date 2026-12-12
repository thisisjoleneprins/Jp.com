/**
 * Newsletter deployment settings (Phase 5A), read at request time from server-only variables. Off unless every
 * required value is present and valid. Production stays off until Phase 6: the test provider is refused on a
 * production deployment, and Resend sends only to the recipient allowlist unless NEWSLETTER_ALLOW_ALL_RECIPIENTS=true.
 */
import { getSecret } from 'astro:env/server';
import { COLLECTION_KEYS } from '../../newsletter';
import type { CollectionKey } from '../../schema';

export type ProviderName = 'resend' | 'fake';

export interface NewsletterConfig {
  ready: true;
  provider: ProviderName;
  providerLabel: string;
  apiKey?: string;
  from: string;
  replyTo: string;
  segmentId: string;
  topics: Record<CollectionKey, string>;
  /** Trusted absolute origin for links in emails (never taken from the request, except for the local test provider). */
  siteUrl?: string;
  /** Lower-case addresses and "@domain" entries; undefined = everyone (Phase 6 only). */
  allowlist?: string[];
  fakeDir?: string;
  /** Who sends the issue (name and postal/contact details), shown in every issue's footer. */
  senderDetails?: string;
}
export type NewsletterState = NewsletterConfig | { ready: false; reason: string };

const EMAIL = /^[^\s@<>",;:()]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const isEmail = (s: string) => s.length <= 254 && EMAIL.test(s);
const FROM = /^(?:[^<>"\r\n]{1,80} <([^<>\s]+)>|([^<>\s]+))$/;
const ID = /^[A-Za-z0-9_-]{6,64}$/;
const truthy = (v: string | undefined) => /^(1|true|yes|on)$/i.test(v?.trim() ?? '');
const env = (k: Parameters<typeof getSecret>[0]) => getSecret(k)?.trim() || undefined;

export function parseSiteUrl(v: string | undefined, allowLocalHttp: boolean): string | undefined {
  if (!v) return undefined;
  try {
    const u = new URL(v);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.username || u.password || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) return undefined;
    if (u.protocol === 'https:' || (allowLocalHttp && local && u.protocol === 'http:')) return u.origin;
  } catch {}
  return undefined;
}

/** Sign-up (5A): the footer switch for this deployment, then the shared provider settings. */
export function newsletterConfig(): NewsletterState {
  if (!truthy(env('NEWSLETTER_SIGNUP_ENABLED'))) return { ready: false, reason: 'switched off (NEWSLETTER_SIGNUP_ENABLED is not true)' };
  return providerSettings();
}

/**
 * Shared provider settings, independent of any one feature's on/off switch (sign-up, campaigns, test emails each add
 * their own gate on top). Same production rules everywhere: the test provider is refused on production, and Resend
 * only emails the allowlist unless NEWSLETTER_ALLOW_ALL_RECIPIENTS=true (Phase 6).
 */
export function providerSettings(): NewsletterState {
  const provider = (env('NEWSLETTER_PROVIDER') ?? 'fake').toLowerCase();
  const production = process.env.VERCEL_ENV === 'production';
  const allowAll = truthy(env('NEWSLETTER_ALLOW_ALL_RECIPIENTS'));
  const allowlistRaw = env('NEWSLETTER_RECIPIENT_ALLOWLIST');
  const allowlist = allowlistRaw?.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allowlist?.some((a) => !(isEmail(a) || /^@[a-z0-9.-]+\.[a-z]{2,}$/.test(a)))) return { ready: false, reason: 'NEWSLETTER_RECIPIENT_ALLOWLIST has an entry that is not an address or @domain' };

  if (provider === 'fake') {
    if (production) return { ready: false, reason: 'the test provider is not allowed on a production deployment' };
    const siteUrl = parseSiteUrl(env('NEWSLETTER_SITE_URL'), true);
    if (env('NEWSLETTER_SITE_URL') && !siteUrl) return { ready: false, reason: 'NEWSLETTER_SITE_URL must be an origin like https://joleneprins.com' };
    return {
      ready: true, provider: 'fake', providerLabel: 'test mail (nothing is really sent)',
      from: env('NEWSLETTER_FROM') ?? 'Jolene Prins <stories@example.test>', replyTo: env('NEWSLETTER_REPLY_TO') ?? 'reply@example.test',
      segmentId: 'fake-segment', topics: { 'beyond-two-worlds': 'fake-topic-two-worlds', 'beyond-the-work': 'fake-topic-the-work' },
      siteUrl, allowlist, fakeDir: env('NEWSLETTER_FAKE_DIR') ?? '.data/newsletter-fake',
      senderDetails: env('NEWSLETTER_SENDER_DETAILS') ?? 'Jolene Prins · Amsterdam (test sender details)',
    };
  }
  if (provider !== 'resend') return { ready: false, reason: 'NEWSLETTER_PROVIDER must be resend or fake' };

  const apiKey = env('RESEND_API_KEY');
  if (!apiKey || !/^re_[A-Za-z0-9_]{8,}$/.test(apiKey)) return { ready: false, reason: 'RESEND_API_KEY is missing or malformed' };
  const from = env('NEWSLETTER_FROM');
  const m = from?.match(FROM);
  if (!from || !m || !isEmail(m[1] ?? m[2])) return { ready: false, reason: 'NEWSLETTER_FROM must look like: Jolene Prins <stories@news.joleneprins.com>' };
  const replyTo = env('NEWSLETTER_REPLY_TO');
  if (!replyTo || !isEmail(replyTo)) return { ready: false, reason: 'NEWSLETTER_REPLY_TO must be the monitored inbox address' };
  const segmentId = env('RESEND_SEGMENT_ID');
  if (!segmentId || !ID.test(segmentId)) return { ready: false, reason: 'RESEND_SEGMENT_ID is missing' };
  const t1 = env('RESEND_TOPIC_BEYOND_TWO_WORLDS'), t2 = env('RESEND_TOPIC_BEYOND_THE_WORK');
  if (!t1 || !t2 || !ID.test(t1) || !ID.test(t2) || t1 === t2) return { ready: false, reason: 'RESEND_TOPIC_BEYOND_TWO_WORLDS and RESEND_TOPIC_BEYOND_THE_WORK must be two different Topic IDs' };
  const siteUrl = parseSiteUrl(env('NEWSLETTER_SITE_URL'), false);
  if (!siteUrl) return { ready: false, reason: 'NEWSLETTER_SITE_URL must be an https origin (the address readers open from the email)' };
  if (!allowAll && !allowlist?.length) return { ready: false, reason: 'set NEWSLETTER_RECIPIENT_ALLOWLIST (test inboxes) — sending to everyone needs Phase 6 approval' };
  return {
    ready: true, provider: 'resend', providerLabel: 'Resend', apiKey, from, replyTo, segmentId,
    topics: { 'beyond-two-worlds': t1, 'beyond-the-work': t2 }, siteUrl, allowlist: allowAll ? undefined : allowlist,
    senderDetails: env('NEWSLETTER_SENDER_DETAILS'),
  };
}

export type Gate = { ok: true; cfg: NewsletterConfig } | { ok: false; reason: string };

/** Issues to subscribers (5B): NEWSLETTER_CAMPAIGNS_ENABLED + valid provider settings + sender details for the footer. */
export function campaignDelivery(): Gate {
  if (!truthy(env('NEWSLETTER_CAMPAIGNS_ENABLED'))) return { ok: false, reason: 'Sending issues is switched off on this site (NEWSLETTER_CAMPAIGNS_ENABLED).' };
  const cfg = providerSettings();
  if (!cfg.ready) return { ok: false, reason: `Newsletter sending isn’t set up on this site: ${cfg.reason}.` };
  if (!cfg.senderDetails) return { ok: false, reason: 'Sender details for the email footer are missing (NEWSLETTER_SENDER_DETAILS).' };
  return { ok: true, cfg };
}

/** Scheduling a real test on a preview (allowlist mode) needs an isolated test segment: off unless explicitly allowed. */
export const previewSchedulingAllowed = (cfg: NewsletterConfig) =>
  cfg.provider === 'fake' || !cfg.allowlist || truthy(env('NEWSLETTER_PREVIEW_SCHEDULING'));

/** Test emails (5B): only the configured owner/test inboxes, filtered by the preview allowlist. */
export function testDelivery(): Gate & { recipients?: string[] } {
  const cfg = providerSettings();
  if (!cfg.ready) return { ok: false, reason: `Newsletter sending isn’t set up on this site: ${cfg.reason}.` };
  const list = (env('NEWSLETTER_TEST_RECIPIENTS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return { ok: false, reason: 'No test inbox is configured (NEWSLETTER_TEST_RECIPIENTS).' };
  if (list.some((a) => !isEmail(a))) return { ok: false, reason: 'NEWSLETTER_TEST_RECIPIENTS has an entry that is not an email address.' };
  const recipients = list.filter((a) => recipientAllowed(cfg, a));
  if (!recipients.length) return { ok: false, reason: 'None of the test inboxes is on this preview’s recipient allowlist.' };
  return { ok: true, cfg, recipients };
}

/** The https origin used in emails: the configured one, else the published site address. */
export const emailOrigin = (cfg: NewsletterConfig | undefined, fallback: string) => cfg?.siteUrl && cfg.siteUrl.startsWith('https://') ? cfg.siteUrl : fallback;

/** Whether a real email may go to this address on this deployment. */
export function recipientAllowed(cfg: NewsletterConfig, email: string): boolean {
  if (!cfg.allowlist) return true;
  const e = email.toLowerCase();
  return cfg.allowlist.some((a) => (a.startsWith('@') ? e.endsWith(a) : e === a));
}

export const allTopicIds = (cfg: NewsletterConfig) => COLLECTION_KEYS.map((k) => cfg.topics[k]);
