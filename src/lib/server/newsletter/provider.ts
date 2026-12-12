/**
 * Email provider adapters (Phase 5A). Resend in real deployments; a file-backed fake that models Resend's documented
 * contact rules for local development and tests (nothing leaves the machine). Errors carry a short code only —
 * never an address, a token or a key — so they are safe to store and log.
 */
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { NewsletterConfig } from './config';

export type Subscription = 'opt_in' | 'opt_out';
export interface ContactSnapshot {
  exists: boolean;
  id?: string;
  unsubscribed?: boolean;
  segments: string[];
  /** Explicit choice per Topic ID; absent = the Topic's default applies (our Topics default to opt-out). */
  topics: Record<string, Subscription>;
}
export interface TransactionalEmail { to: string; subject: string; html: string; text: string; idempotencyKey: string; tag: string }

export interface Provider {
  name: 'resend' | 'fake';
  sendTransactional(mail: TransactionalEmail): Promise<{ id: string }>;
  snapshot(email: string): Promise<ContactSnapshot>;
  createContact(email: string, unsubscribed: boolean): Promise<string>;
  addToSegment(contactId: string, segmentId: string): Promise<void>;
  updateTopics(contactId: string, topics: { id: string; subscription: Subscription }[]): Promise<void>;
  setUnsubscribed(contactId: string, unsubscribed: boolean): Promise<void>;
  // Broadcasts (5B). Resend documents no idempotency keys for these: callers reconcile by name / id instead.
  createBroadcast(b: NewBroadcast): Promise<string>;
  getBroadcast(id: string): Promise<BroadcastInfo>;
  listBroadcasts(): Promise<BroadcastInfo[]>;
  sendBroadcast(id: string, scheduledAt?: string): Promise<void>;
  cancelBroadcast(id: string): Promise<void>;
  segmentContacts(segmentId: string): Promise<string[]>;
}
export interface NewBroadcast { name: string; segmentId: string; topicId: string; subject: string; previewText: string; html: string; text: string }
/** Resend statuses: draft, scheduled, queued, sent, canceled (a canceled queue). */
export interface BroadcastInfo { id: string; name: string; status: string; scheduledAt: string | null; sentAt: string | null; segmentId?: string; topicId?: string }
function info(b: any): BroadcastInfo { return infoOf(b); }
const infoOf = (b: any): BroadcastInfo => ({
  id: String(b.id), name: String(b.name ?? ''), status: String(b.status ?? 'unknown'), scheduledAt: b.scheduled_at ?? null, sentAt: b.sent_at ?? null,
  segmentId: b.segment_id ?? b.audience_id ?? undefined, topicId: b.topic_id ?? undefined,
});

export class ProviderError extends Error {
  constructor(public code: string, public status = 0) { super(code); }
}

export function provider(cfg: NewsletterConfig): Provider {
  return cfg.provider === 'resend' ? resend(cfg) : fake(cfg);
}

// ── Resend ────────────────────────────────────────────────────────────────────────────────────────────────────────
function resend(cfg: NewsletterConfig): Provider {
  const base = 'https://api.resend.com';
  async function call<T>(op: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(base + path, {
          method, signal: AbortSignal.timeout(10_000),
          headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json', 'User-Agent': 'joleneprins.com', ...headers },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (err) {
        throw new ProviderError(`${op}:${(err as Error).name === 'TimeoutError' ? 'timeout' : 'network'}`);
      }
      if (res.status === 429 && attempt < 2) { await new Promise((r) => setTimeout(r, 700 * (attempt + 1))); continue; }
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new ProviderError(`${op}:${res.status}:${String(data?.name ?? 'error').replace(/[^a-z_]/gi, '').slice(0, 40)}`, res.status);
      return data as T;
    }
  }
  const enc = encodeURIComponent;
  return {
    name: 'resend',
    async sendTransactional(m) {
      const r = await call<{ id: string }>('send', 'POST', '/emails', {
        from: cfg.from, to: [m.to], reply_to: cfg.replyTo, subject: m.subject, html: m.html, text: m.text,
        tags: [{ name: 'category', value: m.tag }],
      }, { 'Idempotency-Key': m.idempotencyKey });
      return { id: String(r.id) };
    },
    async snapshot(email) {
      let contact: { id: string; unsubscribed: boolean };
      try { contact = await call('contact-get', 'GET', `/contacts/${enc(email)}`); }
      catch (err) { if (err instanceof ProviderError && err.status === 404) return { exists: false, segments: [], topics: {} }; throw err; }
      const topics = await call<{ data: { id: string; subscription: Subscription }[] }>('topics-get', 'GET', `/contacts/${enc(contact.id)}/topics?limit=100`);
      const segments = await call<{ data: { id: string }[] }>('segments-get', 'GET', `/contacts/${enc(contact.id)}/segments?limit=100`);
      return {
        exists: true, id: contact.id, unsubscribed: !!contact.unsubscribed,
        segments: (segments.data ?? []).map((s) => s.id),
        topics: Object.fromEntries((topics.data ?? []).filter((t) => t.subscription === 'opt_in' || t.subscription === 'opt_out').map((t) => [t.id, t.subscription])),
      };
    },
    async createContact(email, unsubscribed) {
      return String((await call<{ id: string }>('contact-create', 'POST', '/contacts', { email, unsubscribed })).id);
    },
    async addToSegment(id, segmentId) { await call('segment-add', 'POST', `/contacts/${enc(id)}/segments/${enc(segmentId)}`); },
    async updateTopics(id, topics) { await call('topics-update', 'PATCH', `/contacts/${enc(id)}/topics`, topics); },
    async setUnsubscribed(id, unsubscribed) { await call('contact-update', 'PATCH', `/contacts/${enc(id)}`, { unsubscribed }); },
    async createBroadcast(b) {
      const r = await call<{ id: string }>('broadcast-create', 'POST', '/broadcasts', {
        name: b.name, segment_id: b.segmentId, topic_id: b.topicId, from: cfg.from, reply_to: cfg.replyTo,
        subject: b.subject, preview_text: b.previewText, html: b.html, text: b.text,
      });
      return String(r.id);
    },
    async getBroadcast(id) { return info(await call('broadcast-get', 'GET', `/broadcasts/${enc(id)}`)); },
    async listBroadcasts() {
      const all: BroadcastInfo[] = [];
      let after = '';
      for (let page = 0; page < 20; page++) {
        const r = await call<{ data: any[]; has_more: boolean }>('broadcast-list', 'GET', `/broadcasts?limit=100${after ? `&after=${enc(after)}` : ''}`);
        all.push(...(r.data ?? []).map(info));
        if (!r.has_more || !r.data?.length) return all;
        after = String(r.data.at(-1).id);
      }
      throw new ProviderError('broadcast-list:too_many');
    },
    async sendBroadcast(id, scheduledAt) { await call('broadcast-send', 'POST', `/broadcasts/${enc(id)}/send`, scheduledAt ? { scheduled_at: scheduledAt } : {}); },
    async cancelBroadcast(id) { await call('broadcast-cancel', 'POST', `/broadcasts/${enc(id)}/cancel`); },
    async segmentContacts(segmentId) {
      const out: string[] = [];
      let after = '';
      for (let page = 0; page < 50; page++) {
        const r = await call<{ data: { id: string; email: string }[]; has_more: boolean }>('segment-contacts', 'GET', `/segments/${enc(segmentId)}/contacts?limit=100${after ? `&after=${enc(after)}` : ''}`);
        out.push(...(r.data ?? []).map((c) => String(c.email).toLowerCase()));
        if (!r.has_more || !r.data?.length) return out;
        after = String(r.data.at(-1)!.id);
      }
      throw new ProviderError('segment-contacts:too_many');
    },
  };
}

// ── Fake (local and tests) ────────────────────────────────────────────────────────────────────────────────────────
// State lives in <dir>/state.json so a test process can inspect it, simulate a reader's preference change, and inject
// failures ({ op, times, after? }) or delays between calls. Models Resend's documented rules: a contact gets a
// Topic-targeted Broadcast only if it is in the segment, not globally unsubscribed, and opted in to that Topic
// (explicitly, or through the Topic's default).
interface FakeState {
  contacts: Record<string, { id: string; email: string; unsubscribed: boolean; segments: string[]; topics: Record<string, Subscription> }>;
  outbox: { id: string; to: string; subject: string; html: string; text: string; tag: string; at: string; from: string; replyTo: string }[];
  idempotency: Record<string, { id: string; hash: string }>;
  fail: { op: string; times: number; mode?: 'before' | 'after' }[];
  delayMs?: Record<string, number>;
  calls: string[];
  // Broadcasts (5B) — optional so 5A state files stay readable.
  broadcasts?: FakeBroadcast[];
  deliveries?: { broadcast: string; to: string; subject: string; html: string; text: string; at: string }[];
  /** Deterministic clock for scheduling tests (ISO); absent = real time. */
  now?: string;
  /** Delay between "send now" and delivery, and how many messages a queued broadcast delivers per provider call. */
  queueDelayMs?: number;
  batchSize?: number;
}
interface FakeBroadcast {
  id: string; name: string; segment_id: string; topic_id: string; subject: string; preview_text: string; html: string; text: string;
  status: 'draft' | 'scheduled' | 'queued' | 'sent' | 'canceled'; created_at: string; scheduled_at: string | null; sent_at: string | null;
  deliver_after?: number; delivered: string[];
}

function fake(cfg: NewsletterConfig): Provider {
  const dir = cfg.fakeDir!;
  const file = join(dir, 'state.json');
  const load = (): FakeState => {
    try { return JSON.parse(readFileSync(file, 'utf8')); }
    catch { return { contacts: {}, outbox: [], idempotency: {}, fail: [], calls: [] }; }
  };
  const save = (s: FakeState) => { mkdirSync(dir, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(s, null, 1)); renameSync(tmp, file); };
  const nowMs = (s: FakeState) => (s.now ? Date.parse(s.now) : Date.now());
  // The provider's own scheduler and delivery: runs before every call, using contacts and preferences AT DELIVERY TIME.
  const tick = (s: FakeState) => {
    const now = nowMs(s);
    for (const b of s.broadcasts ?? []) {
      if (b.status === 'scheduled' && b.scheduled_at && Date.parse(b.scheduled_at) <= now) { b.status = 'queued'; b.deliver_after = now; }
      if (b.status !== 'queued' || now < (b.deliver_after ?? 0)) continue;
      const eligible = Object.values(s.contacts)
        .filter((c) => c.segments.includes(b.segment_id) && !c.unsubscribed && c.topics[b.topic_id] === 'opt_in' && !b.delivered.includes(c.email));
      const batch = eligible.slice(0, s.batchSize ?? eligible.length);
      for (const c of batch) {
        const unsub = `https://unsubscribe.fake.test/${b.id}/${encodeURIComponent(c.email)}`;
        s.deliveries = [...(s.deliveries ?? []), { broadcast: b.id, to: c.email, subject: b.subject, html: b.html.replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}', unsub), text: b.text.replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}', unsub), at: new Date(now).toISOString() }];
        b.delivered.push(c.email);
      }
      if (batch.length === eligible.length) { b.status = 'sent'; b.sent_at = new Date(now).toISOString(); }
    }
  };
  async function op<T>(name: string, fn: (s: FakeState) => T): Promise<T> {
    const delay = load().delayMs?.[name];
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const s = load();
    s.calls.push(name);
    tick(s);
    const f = s.fail.find((x) => x.op === name && x.times > 0);
    if (f) f.times--;
    if (f && f.mode !== 'after') { save(s); throw new ProviderError(`${name}:500:fake_failure`, 500); }
    const out = fn(s);
    save(s);
    if (f) throw new ProviderError(`${name}:timeout`); // "after": applied at the provider, but the reply was lost
    return out;
  }
  const find = (s: FakeState, email: string) => Object.values(s.contacts).find((c) => c.email === email.toLowerCase());
  const need = (s: FakeState, id: string) => { const c = s.contacts[id]; if (!c) throw new ProviderError('contact:404:not_found', 404); return c; };
  return {
    name: 'fake',
    sendTransactional: (m) => op('send', (s) => {
      const hash = JSON.stringify([m.to, m.subject, m.html, m.text]);
      const seen = s.idempotency[m.idempotencyKey];
      if (seen) { if (seen.hash !== hash) throw new ProviderError('send:409:invalid_idempotent_request', 409); return { id: seen.id }; }
      const id = randomUUID();
      s.idempotency[m.idempotencyKey] = { id, hash };
      s.outbox.push({ id, to: m.to, subject: m.subject, html: m.html, text: m.text, tag: m.tag, at: new Date().toISOString(), from: cfg.from, replyTo: cfg.replyTo });
      return { id };
    }),
    snapshot: (email) => op('snapshot', (s) => {
      const c = find(s, email);
      return c ? { exists: true, id: c.id, unsubscribed: c.unsubscribed, segments: [...c.segments], topics: { ...c.topics } } : { exists: false, segments: [], topics: {} };
    }),
    createContact: (email, unsubscribed) => op('contact-create', (s) => {
      if (find(s, email)) throw new ProviderError('contact-create:409:already_exists', 409);
      const id = randomUUID();
      s.contacts[id] = { id, email: email.toLowerCase(), unsubscribed, segments: [], topics: {} };
      return id;
    }),
    addToSegment: (id, segmentId) => op('segment-add', (s) => { const c = need(s, id); if (!c.segments.includes(segmentId)) c.segments.push(segmentId); }),
    updateTopics: (id, topics) => op('topics-update', (s) => { const c = need(s, id); for (const t of topics) c.topics[t.id] = t.subscription; }),
    setUnsubscribed: (id, unsubscribed) => op('contact-update', (s) => { need(s, id).unsubscribed = unsubscribed; }),
    createBroadcast: (b) => op('broadcast-create', (s) => {
      if (!b.segmentId || !b.topicId || !b.subject || !b.html) throw new ProviderError('broadcast-create:422:validation_error', 422);
      const id = randomUUID();
      (s.broadcasts ??= []).push({ id, name: b.name, segment_id: b.segmentId, topic_id: b.topicId, subject: b.subject, preview_text: b.previewText, html: b.html, text: b.text,
        status: 'draft', created_at: new Date(nowMs(s)).toISOString(), scheduled_at: null, sent_at: null, delivered: [] });
      return id;
    }),
    getBroadcast: (id) => op('broadcast-get', (s) => { const b = (s.broadcasts ?? []).find((x) => x.id === id); if (!b) throw new ProviderError('broadcast-get:404:not_found', 404); return info(b); }),
    listBroadcasts: () => op('broadcast-list', (s) => (s.broadcasts ?? []).map(info)),
    sendBroadcast: (id, scheduledAt) => op('broadcast-send', (s) => {
      const b = (s.broadcasts ?? []).find((x) => x.id === id);
      if (!b) throw new ProviderError('broadcast-send:404:not_found', 404);
      if (b.status !== 'draft') throw new ProviderError('broadcast-send:422:not_draft', 422);
      if (scheduledAt) { b.status = 'scheduled'; b.scheduled_at = new Date(scheduledAt).toISOString(); }
      else { b.status = 'queued'; b.deliver_after = nowMs(s) + (s.queueDelayMs ?? 0); }
    }),
    cancelBroadcast: (id) => op('broadcast-cancel', (s) => {
      const b = (s.broadcasts ?? []).find((x) => x.id === id);
      if (!b) throw new ProviderError('broadcast-cancel:404:not_found', 404);
      if (b.status === 'scheduled') { b.status = 'draft'; b.scheduled_at = null; }
      else if (b.status === 'queued') b.status = 'canceled';
      else throw new ProviderError('broadcast-cancel:422:not_cancelable', 422);
    }),
    segmentContacts: (segmentId) => op('segment-contacts', (s) => Object.values(s.contacts).filter((c) => c.segments.includes(segmentId)).map((c) => c.email)),
  };
}
