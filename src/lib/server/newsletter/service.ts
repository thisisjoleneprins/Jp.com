/**
 * Newsletter audience (Phase 5A): sign-up requests, double opt-in confirmation and the safe hand-over to the provider.
 *
 *  - Sign-up stores a request with a SHA-256 digest of a random token and emails the link. Responses are generic, so
 *    nobody can learn whether an address is already subscribed. Throttling is stored in the database (works across
 *    serverless instances).
 *  - Opening the link only shows a page; the explicit "Confirm subscription" POST is what consents (link scanners that
 *    fetch the URL subscribe nobody).
 *  - Applying a confirmation at the provider is ordered so a half-configured contact is never eligible for a campaign,
 *    never resets choices the person already has, and never lifts an opt-out made after the request was confirmed.
 *    The provider remains the authority for who can currently receive email.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { db } from '../db';
import { getSettings } from '../../content';
import { CONSENT_TEXTS, COLLECTION_KEYS, isCollectionKey, type StatusCode } from '../../newsletter';
import type { CollectionKey } from '../../schema';
import { newsletterConfig, recipientAllowed, isEmail, allTopicIds, type NewsletterConfig } from './config';
import { provider, ProviderError, type ContactSnapshot, type Subscription } from './provider';
import { confirmationEmail } from './mail';

export const LINK_HOURS = 48;          // a confirmation link works this long
export const RETRY_HOURS = 24;         // a confirmed request may be (re)applied this long after the click
const LEASE_SECONDS = 90;              // an apply that dies mid-way can be retried after this
const LIMITS = { perAddress10m: 5, perAddressDay: 20, perEmailDay: 3, globalHour: 100, duplicateMinutes: 10 };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const emailHash = (email: string) => sha256(`jp-newsletter\n${email}`);
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface SubscribeInput { email: string; collections: string[]; consentVersion: string; honeypot: string; ip: string; origin: string }
export interface Outcome { code: StatusCode; status: number }
const out = (code: StatusCode, status = 200): Outcome => ({ code, status });

async function count(key: string, minutes: number): Promise<number> {
  const [r] = await (await db()).query<{ n: number }>(`SELECT count(*)::int AS n FROM newsletter_rate_events WHERE key = $1 AND at > now() - make_interval(mins => $2)`, [key, minutes]);
  return r.n;
}
async function lock(key: string, holder: string, seconds: number): Promise<boolean> {
  const rows = await (await db()).query(
    `INSERT INTO newsletter_locks (key, holder, until) VALUES ($1, $2, now() + make_interval(secs => $3))
     ON CONFLICT (key) DO UPDATE SET holder = EXCLUDED.holder, until = EXCLUDED.until
       WHERE newsletter_locks.until < now() OR newsletter_locks.holder = EXCLUDED.holder
     RETURNING holder`, [key, holder, seconds]);
  return rows.length === 1;
}
const unlock = async (key: string, holder: string) => { await (await db()).query(`DELETE FROM newsletter_locks WHERE key = $1 AND holder = $2`, [key, holder]); };

/** Published footer switch + valid deployment settings. */
export async function signupOpen(): Promise<NewsletterConfig | undefined> {
  const cfg = newsletterConfig();
  if (!cfg.ready) return undefined;
  return (await getSettings()).footer.newsletterEnabled ? cfg : undefined;
}

export async function subscribe(input: SubscribeInput): Promise<Outcome> {
  const cfg = await signupOpen();
  if (!cfg) return out('off', 503);
  const q = await db();
  const ipKey = `ip:${sha256(input.ip)}`;
  if ((await count(ipKey, 10)) >= LIMITS.perAddress10m || (await count(ipKey, 1440)) >= LIMITS.perAddressDay || (await count('all', 60)) >= LIMITS.globalHour)
    return out('limited', 429);
  await q.query(`INSERT INTO newsletter_rate_events (key) VALUES ($1), ('all')`, [ipKey]);
  if (input.honeypot) return out('check-email', 202);

  const email = input.email.trim().toLowerCase();
  const collections = [...new Set(input.collections)].filter(isCollectionKey).sort((a, b) => COLLECTION_KEYS.indexOf(a) - COLLECTION_KEYS.indexOf(b));
  if (!isEmail(email) || !collections.length || collections.length !== new Set(input.collections).size || !CONSENT_TEXTS[input.consentVersion]) return out('invalid', 400);
  if (!recipientAllowed(cfg, email)) return out('check-email', 202); // preview allowlist: nothing stored, nothing sent

  const hash = emailHash(email), holder = randomUUID(), subKey = `sub:${hash}`;
  if (!(await lock(subKey, holder, 30))) return out('check-email', 202); // an identical submission is being handled
  try {
    if ((await count(`mail:${hash}`, 1440)) >= LIMITS.perEmailDay) return out('check-email', 202);
    const [dup] = await q.query(
      `SELECT 1 FROM newsletter_requests WHERE email_hash = $1 AND status = 'pending' AND mail_status = 'accepted' AND collections = $2::text[]
         AND requested_at > now() - make_interval(mins => $3) LIMIT 1`, [hash, collections, LIMITS.duplicateMinutes]);
    if (dup) return out('check-email', 202);

    const id = randomUUID(), token = randomBytes(32).toString('base64url');
    await q.query(
      `INSERT INTO newsletter_requests (id, email, email_hash, collections, consent_version, token_hash, expires_at)
       VALUES ($1, $2, $3, $4::text[], $5, $6, now() + make_interval(hours => $7))`,
      [id, email, hash, collections, input.consentVersion, sha256(token), LINK_HOURS]);
    await q.query(`INSERT INTO newsletter_rate_events (key) VALUES ($1)`, [`mail:${hash}`]);

    const settings = await getSettings();
    const labels = collections.map((k) => settings.collections.find((c) => c.key === k)?.label ?? k);
    const link = `${cfg.siteUrl ?? input.origin}/newsletter/confirm?token=${token}`;
    const mail = confirmationEmail({ link, collections: labels, brand: settings.brand.name });
    try {
      const sent = await provider(cfg).sendTransactional({ to: email, ...mail, idempotencyKey: `jp-nl-confirm-${id}`, tag: 'newsletter_confirm' });
      await q.query(`UPDATE newsletter_requests SET mail_status = 'accepted', mail_id = $2 WHERE id = $1`, [id, sent.id]);
    } catch (err) {
      const code = err instanceof ProviderError ? err.code : 'send:unexpected';
      await q.query(`UPDATE newsletter_requests SET mail_status = 'failed', status = 'expired', expires_at = now(), last_error = $2 WHERE id = $1`, [id, code]);
      console.error('newsletter: confirmation email not accepted:', code);
      return out('send-failed', 503);
    }
    return out('check-email', 202);
  } finally {
    await unlock(subKey, holder);
    await housekeeping().catch(() => {});
  }
}

/** Deletes unconfirmed requests 30 days after expiry, old throttling rows and dead locks. */
async function housekeeping() {
  if (Math.random() > 0.2) return;
  const q = await db();
  await q.query(`DELETE FROM newsletter_requests WHERE status IN ('pending', 'expired') AND confirmed_at IS NULL AND expires_at < now() - interval '30 days'`);
  await q.query(`DELETE FROM newsletter_rate_events WHERE at < now() - interval '2 days'`);
  await q.query(`DELETE FROM newsletter_locks WHERE until < now() - interval '1 hour'`);
}

interface Row {
  id: string; email: string; email_hash: string; collections: string[]; status: string; expired: boolean; retry_open: boolean;
  lease_live: boolean; confirmed_at: string | null; baseline: Baseline | null; consent_version: string;
}
type Baseline = ContactSnapshot;

async function byToken(token: string): Promise<Row | undefined> {
  if (!TOKEN.test(token)) return undefined;
  const [r] = await (await db()).query<Row>(
    `SELECT id, email, email_hash, collections, status, confirmed_at, baseline, consent_version,
            expires_at < now() AS expired,
            (confirmed_at IS NOT NULL AND confirmed_at > now() - make_interval(hours => $2)) AS retry_open,
            (lease_until IS NOT NULL AND lease_until > now()) AS lease_live
     FROM newsletter_requests WHERE token_hash = $1`, [sha256(token), RETRY_HOURS]);
  return r;
}

export type PageState = { state: 'confirm' | 'retry'; collections: CollectionKey[]; consentVersion: string } | { state: StatusCode };

/** What the confirmation page shows for a token (GET: reads only, never changes anything). */
export async function inspect(token: string): Promise<PageState> {
  const r = await byToken(token);
  if (!r) return { state: 'link-invalid' };
  const collections = r.collections.filter(isCollectionKey), consentVersion = r.consent_version;
  switch (r.status) {
    case 'pending': return r.expired ? { state: 'expired' } : { state: 'confirm', collections, consentVersion };
    case 'applying': return r.lease_live ? { state: 'busy' } : r.retry_open ? { state: 'retry', collections, consentVersion } : { state: 'stale' };
    case 'failed': return r.retry_open ? { state: 'retry', collections, consentVersion } : { state: 'stale' };
    case 'complete': return { state: 'used' };
    case 'stale': return { state: 'stale' };
    default: return { state: 'expired' };
  }
}

/** The explicit confirmation (POST). Records consent, then applies it at the provider. */
export async function confirm(token: string): Promise<Outcome> {
  const r = await byToken(token);
  if (!r) return out('link-invalid', 404);
  if (r.status === 'complete') return out('used', 409);
  if (r.status === 'stale') return out('stale', 409);
  if (r.status === 'expired' || (r.status === 'pending' && r.expired)) {
    await (await db()).query(`UPDATE newsletter_requests SET status = 'expired' WHERE id = $1 AND status = 'pending'`, [r.id]);
    return out('expired', 410);
  }
  if ((r.status === 'failed' || r.status === 'applying') && !r.retry_open) {
    await (await db()).query(`UPDATE newsletter_requests SET status = 'stale', lease_until = NULL, last_error = 'retry-window-closed' WHERE id = $1 AND status IN ('failed', 'applying') AND (lease_until IS NULL OR lease_until < now())`, [r.id]);
    return out('stale', 409);
  }
  const cfg = newsletterConfig();
  if (!cfg.ready) return out('unavailable', 503); // nothing recorded: the link keeps working until it expires
  return apply(r.id, cfg);
}

async function apply(id: string, cfg: NewsletterConfig): Promise<Outcome> {
  const q = await db();
  // Atomic claim: only one request/tab can hold a given confirmation at a time. confirmed_at is the consent record.
  const [row] = await q.query<Row & { baseline: Baseline | null }>(
    `UPDATE newsletter_requests SET status = 'applying', confirmed_at = coalesce(confirmed_at, now()), attempts = attempts + 1,
            lease_until = now() + make_interval(secs => $2), last_error = NULL
     WHERE id = $1 AND ((status = 'pending' AND expires_at > now()) OR status = 'failed' OR (status = 'applying' AND lease_until < now()))
     RETURNING id, email, email_hash, collections, status, confirmed_at, baseline`, [id, LEASE_SECONDS]);
  if (!row) {
    const [now] = await q.query<{ status: string }>(`SELECT status FROM newsletter_requests WHERE id = $1`, [id]);
    return now?.status === 'complete' ? out('used', 409) : now?.status === 'stale' ? out('stale', 409) : out('busy', 409);
  }
  const lockKey = `apply:${row.email_hash}`;
  if (!(await lock(lockKey, row.id, LEASE_SECONDS))) {
    await q.query(`UPDATE newsletter_requests SET status = 'failed', lease_until = NULL, last_error = 'busy' WHERE id = $1 AND status = 'applying'`, [row.id]);
    return out('busy', 409);
  }
  const finish = async (status: 'complete' | 'failed' | 'stale', extra: { error?: string; applied?: unknown; contact?: string } = {}) => {
    await q.query(
      `UPDATE newsletter_requests SET status = $2, lease_until = NULL, last_error = $3, applied = coalesce($4::jsonb, applied),
              provider_contact = coalesce($5, provider_contact), completed_at = CASE WHEN $2 = 'complete' THEN now() ELSE completed_at END
       WHERE id = $1 AND status = 'applying'`,
      [row.id, status, extra.error ?? null, extra.applied === undefined ? null : JSON.stringify(extra.applied), extra.contact ?? null]);
    await unlock(lockKey, row.id);
  };
  try {
    // A newer request for this address finished after this one was confirmed: this one no longer reflects their wishes.
    const [newer] = await q.query(
      `SELECT 1 FROM newsletter_requests WHERE email_hash = $1 AND id <> $2 AND status = 'complete' AND completed_at > $3 LIMIT 1`,
      [row.email_hash, row.id, row.confirmed_at]);
    if (newer) { await finish('stale', { error: 'superseded' }); return out('stale', 409); }

    const p = provider(cfg);
    const current = await p.snapshot(row.email);
    let baseline = row.baseline;
    if (!baseline) {
      baseline = current;
      await q.query(`UPDATE newsletter_requests SET baseline = $2::jsonb WHERE id = $1 AND baseline IS NULL`, [row.id, JSON.stringify(current)]);
    }
    const selected = row.collections.filter(isCollectionKey).map((k) => cfg.topics[k]);
    // Retry after a failure: honour anything the person changed at the provider since the confirmation.
    if (row.baseline) {
      if (baseline.exists && !baseline.unsubscribed && current.unsubscribed) { await finish('stale', { error: 'opted-out-since' }); return out('stale', 409); }
    }
    const keep = selected.filter((t) => !(baseline!.topics[t] === 'opt_in' && current.topics[t] === 'opt_out'));
    if (!keep.length) { await finish('stale', { error: 'topic-opted-out-since' }); return out('stale', 409); }

    // Fresh = no contact yet, or globally unsubscribed: this confirmed request defines the whole choice, and the contact
    // stays globally unsubscribed (ineligible) until every other setting is in place. Otherwise only add Topics.
    const fresh = !baseline.exists || !!baseline.unsubscribed;
    const contactId = current.id ?? (await p.createContact(row.email, true));
    const topics: { id: string; subscription: Subscription }[] = keep.map((t) => ({ id: t, subscription: 'opt_in' }));
    if (fresh) for (const t of allTopicIds(cfg)) if (!keep.includes(t)) topics.push({ id: t, subscription: 'opt_out' });

    if (fresh) {
      await p.updateTopics(contactId, topics);
      if (!current.segments.includes(cfg.segmentId)) await p.addToSegment(contactId, cfg.segmentId);
      await p.setUnsubscribed(contactId, false); // last step: eligible from here
    } else {
      if (!current.segments.includes(cfg.segmentId)) await p.addToSegment(contactId, cfg.segmentId);
      await p.updateTopics(contactId, topics); // last step: eligible for the new Topic(s) from here
    }
    await finish('complete', { applied: { fresh, topics: topics.map((t) => ({ id: t.id, s: t.subscription })) }, contact: contactId });
    return out('confirmed');
  } catch (err) {
    const code = err instanceof ProviderError ? err.code : 'apply:unexpected';
    if (!(err instanceof ProviderError)) console.error('newsletter apply error:', (err as Error).message);
    await finish('failed', { error: code }).catch(() => {});
    return out('retry', 502);
  }
}
