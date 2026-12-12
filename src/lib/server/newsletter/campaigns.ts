/**
 * Newsletter issues (Phase 5B): compose in the Studio, test, then send or schedule through Resend Broadcasts.
 *
 * Every database write is ONE statement (atomic on Neon's HTTP driver and PGlite); there are no BEGIN/COMMIT pairs.
 *  - Drafts carry a version: a save names the version it was based on (stale tabs get 409).
 *  - Approval freezes an immutable snapshot and, in the same statement, puts a hold on the story row. Unpublish
 *    requires no holds, and approval requires the story to be published; both touch the same row, so they can't both win.
 *  - One provider operation at a time per issue (op_id lease), so two tabs or a double click act once.
 *  - Order with the provider: snapshot + claim → create a DRAFT Broadcast named ref#attempt → save its id → send or
 *    schedule. A lost reply is resolved by looking up that id (or, before an id is known, that unique name). Nothing
 *    ever creates a second sendable Broadcast to recover; anything uncertain becomes "Needs review".
 */
import { randomUUID, randomBytes } from 'node:crypto';
import type { z } from 'astro/zod';
import * as S from '../../schema';
import { db } from '../db';
import { pick } from '../../media';
import { isCollectionKey } from '../../newsletter';
import { providerSettings, campaignDelivery, testDelivery, previewSchedulingAllowed, emailOrigin, recipientAllowed, type NewsletterConfig } from './config';
import { provider, ProviderError, type BroadcastInfo } from './provider';
import { renderIssue, type IssueSnapshot, type RenderMode } from './issue-mail';
import { resolveSchedule, DEFAULT_ZONE, describe } from './schedule';

export type Fail = { ok: false; status: number; error: string; code?: string; fields?: Record<string, string[]>; options?: { offset: number; label: string }[]; currentVersion?: number };
const fail = (status: number, error: string, extra: Partial<Fail> = {}): Fail => ({ ok: false, status, error, ...extra });
const LEASE_SECONDS = 90;
export const ACTIVE = ['sending', 'paused', 'scheduled', 'queued', 'needs_review'] as const;

export interface StoryRef { id: string; slug: string; title: string; subtitle?: string; excerpt: string; collection: S.CollectionKey; mainImage?: string; publishedAt?: string }
export interface Campaign {
  id: string; ref: string; status: string; phase: string | null; version: number;
  story_id: string; story_version: number; story: StoryRef; collection: S.CollectionKey;
  subject: string; preview_text: string; intro: string; include_image: boolean;
  snapshot: IssueSnapshot | null; send_mode: 'now' | 'schedule' | null; scheduled_at: string | null; schedule_zone: string | null; schedule_local: string | null;
  attempt: number; provider_name: string | null; broadcast_id: string | null; provider_status: string | null; provider_checked_at: string | null;
  previous_broadcasts: string[]; review_reason: string | null; op_id: string | null; op_live: boolean;
  created_at: string; updated_at: string; approved_at: string | null; sent_at: string | null;
}
const COLS = `id, ref, status, phase, version, story_id, story_version, story, collection, subject, preview_text, intro, include_image, snapshot,
  send_mode, scheduled_at, schedule_zone, schedule_local, attempt, provider_name, broadcast_id, provider_status, provider_checked_at,
  previous_broadcasts, review_reason, op_id, (op_until IS NOT NULL AND op_until > now()) AS op_live, created_at, updated_at, approved_at, sent_at`;
const iso = (v: unknown) => (v == null ? null : new Date(v as any).toISOString());
const row = (r: any): Campaign => ({ ...r, scheduled_at: iso(r.scheduled_at), provider_checked_at: iso(r.provider_checked_at), created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)!, approved_at: iso(r.approved_at), sent_at: iso(r.sent_at) });

async function event(id: string, kind: string, detail = '') {
  await (await db()).query(`INSERT INTO newsletter_campaign_events (campaign_id, kind, detail) VALUES ($1, $2, $3)`, [id, kind, detail.slice(0, 500)]);
}

// ── published content, read directly (never a Studio preview overlay) ──────────────────────────────────────────────
export async function publishedStories(): Promise<(StoryRef & { version: number })[]> {
  const rows = await (await db()).query<{ id: string; published: any; published_version: number }>(
    `SELECT id, published, published_version FROM content_documents WHERE kind = 'story' AND published IS NOT NULL ORDER BY published_at DESC NULLS LAST, id`);
  return rows.map((r) => ({ ...storyRef(r.id, r.published), version: r.published_version }));
}
const storyRef = (id: string, p: any): StoryRef => ({
  id, slug: p.slug, title: p.title, subtitle: p.subtitle || undefined, excerpt: p.excerpt ?? '', collection: p.collection, mainImage: p.mainImage || undefined, publishedAt: p.publishedAt,
});
export async function publishedStory(id: string): Promise<(StoryRef & { version: number; holds: string[] }) | undefined> {
  if (!S.slug.safeParse(id).success) return undefined;
  const [r] = await (await db()).query<{ published: any; published_version: number; newsletter_holds: string[] }>(
    `SELECT published, published_version, newsletter_holds FROM content_documents WHERE kind = 'story' AND id = $1 AND published IS NOT NULL`, [id]);
  return r ? { ...storyRef(id, r.published), version: r.published_version, holds: r.newsletter_holds ?? [] } : undefined;
}
async function publishedSettings(): Promise<z.infer<typeof S.settings>> {
  const [r] = await (await db()).query<{ published: any }>(`SELECT published FROM content_documents WHERE kind = 'settings' AND published IS NOT NULL LIMIT 1`);
  return S.settings.parse(r.published);
}
async function emailImage(assetId: string | undefined, origin: string): Promise<IssueSnapshot['story']['image']> {
  if (!assetId) return undefined;
  const [r] = await (await db()).query<{ published: any }>(`SELECT published FROM content_documents WHERE kind = 'asset' AND id = $1 AND published IS NOT NULL`, [assetId]);
  const a = r && S.asset.safeParse(r.published);
  if (!a || !a.success || a.data.kind !== 'image' || !a.data.sources.jpg?.length) return undefined;
  const src = pick(a.data, 'jpg', 1200);
  return { src: new URL(src, origin + '/').href, alt: a.data.alt, credit: a.data.credit, width: a.data.width, height: a.data.height };
}

/** The email content for a draft as saved (or the frozen snapshot once approved). */
export async function snapshotFor(c: Campaign, cfg?: NewsletterConfig): Promise<IssueSnapshot> {
  if (c.snapshot) return c.snapshot;
  const settings = await publishedSettings();
  const origin = emailOrigin(cfg ?? (providerSettings().ready ? (providerSettings() as NewsletterConfig) : undefined), settings.siteUrl.replace(/\/$/, ''));
  return {
    ref: c.ref, subject: c.subject, previewText: c.preview_text, intro: c.intro, brand: settings.brand.name, origin,
    collectionLabel: settings.collections.find((x) => x.key === c.collection)?.label ?? c.collection,
    senderDetails: cfg?.senderDetails ?? (providerSettings() as NewsletterConfig).senderDetails,
    storyVersion: c.story_version,
    story: { id: c.story.id, title: c.story.title, subtitle: c.story.subtitle, excerpt: c.story.excerpt, url: `${origin}/blog/${c.story.slug}`,
      image: c.include_image ? await emailImage(c.story.mainImage, origin) : undefined },
  };
}
export async function preview(id: string, mode: RenderMode = 'preview') {
  const c = await getCampaign(id);
  return c && { campaign: c, ...renderIssue(await snapshotFor(c), mode) };
}

// ── drafts ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function listCampaigns() {
  return (await (await db()).query(`SELECT ${COLS} FROM newsletter_campaigns ORDER BY updated_at DESC LIMIT 200`)).map(row);
}
export async function getCampaign(id: string): Promise<Campaign | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const [r] = await (await db()).query(`SELECT ${COLS} FROM newsletter_campaigns WHERE id = $1`, [id]);
  return r ? row(r) : undefined;
}
export async function events(id: string) {
  return (await db()).query<{ at: string; kind: string; detail: string }>(`SELECT at, kind, detail FROM newsletter_campaign_events WHERE campaign_id = $1 ORDER BY at, id`, [id]);
}
export async function campaignsForStory(storyId: string) {
  return (await (await db()).query(`SELECT ${COLS} FROM newsletter_campaigns WHERE story_id = $1 AND status = ANY($2::text[])`, [storyId, [...ACTIVE]])).map(row);
}

export async function createCampaign(storyId: string, actor: string): Promise<{ ok: true; id: string } | Fail> {
  const story = await publishedStory(storyId);
  if (!story) return fail(422, 'Choose a published story. Drafts and unpublished stories can’t be sent.');
  const id = randomUUID();
  const ref = `JP-${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString('hex')}`;
  const { version, holds, ...ref_ } = story;
  await (await db()).query(
    `INSERT INTO newsletter_campaigns (id, ref, story_id, story_version, story, collection, subject, preview_text, created_by)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)`,
    [id, ref, storyId, version, JSON.stringify(ref_), story.collection, story.title.slice(0, 150), story.excerpt.slice(0, 200), actor]);
  await event(id, 'created', `Started from “${story.title}” (published revision ${version}).`);
  return { ok: true, id };
}

export interface DraftInput { subject: string; previewText: string; intro: string; collection: string; includeImage: boolean }
export async function saveCampaign(id: string, version: number, input: DraftInput): Promise<{ ok: true; campaign: Campaign } | Fail> {
  const fields: Record<string, string[]> = {};
  const subject = String(input.subject ?? '').trim(), previewText = String(input.previewText ?? '').trim(), intro = String(input.intro ?? '').replace(/\r\n/g, '\n').trim();
  if (!subject) fields.subject = ['Write a subject line.'];
  if (subject.length > 150) fields.subject = ['Keep the subject under 150 characters.'];
  if (/[\r\n]/.test(subject)) fields.subject = ['The subject must be one line.'];
  if (previewText.length > 200) fields.previewText = ['Keep the preview line under 200 characters.'];
  if (intro.length > 1500) fields.intro = ['Keep the introduction under 1,500 characters.'];
  if (!isCollectionKey(input.collection)) fields.collection = ['Choose who receives this issue.'];
  if (Object.keys(fields).length) return fail(422, 'Please check the highlighted fields.', { fields });
  const rows = await (await db()).query(
    `UPDATE newsletter_campaigns SET subject = $3, preview_text = $4, intro = $5, collection = $6, include_image = $7, version = version + 1, updated_at = now()
     WHERE id = $1 AND version = $2 AND status = 'draft' RETURNING ${COLS}`,
    [id, version, subject, previewText, intro, input.collection, !!input.includeImage]);
  if (rows.length) return { ok: true, campaign: row(rows[0]) };
  return conflict(id);
}

async function conflict(id: string): Promise<Fail> {
  const c = await getCampaign(id);
  if (!c) return fail(404, 'This issue no longer exists.');
  if (c.status !== 'draft') return fail(409, 'This issue has been approved for sending, so it can no longer be edited.', { code: 'not-draft', currentVersion: c.version });
  return fail(409, 'This issue was changed somewhere else (another tab or device) after you opened it. Reload to get the latest version — your unsaved text is kept below so you can copy it.', { code: 'stale', currentVersion: c.version });
}

/** Re-select the story's current published revision (the draft otherwise keeps the revision chosen first). */
export async function useLatestStory(id: string, version: number): Promise<{ ok: true; campaign: Campaign } | Fail> {
  const c = await getCampaign(id);
  if (!c) return fail(404, 'This issue no longer exists.');
  const story = await publishedStory(c.story_id);
  if (!story) return fail(409, 'The story is no longer published, so this issue can’t be sent. Publish the story again first.', { code: 'story-unpublished' });
  const { version: sv, holds, ...ref_ } = story;
  const rows = await (await db()).query(
    `UPDATE newsletter_campaigns SET story = $3::jsonb, story_version = $4, version = version + 1, updated_at = now()
     WHERE id = $1 AND version = $2 AND status = 'draft' RETURNING ${COLS}`, [id, version, JSON.stringify(ref_), sv]);
  if (!rows.length) return conflict(id);
  await event(id, 'story-updated', `Now uses published revision ${sv} of the story.`);
  return { ok: true, campaign: row(rows[0]) };
}

export async function deleteCampaign(id: string, version: number): Promise<{ ok: true } | Fail> {
  const rows = await (await db()).query(`DELETE FROM newsletter_campaigns WHERE id = $1 AND version = $2 AND status = 'draft' AND broadcast_id IS NULL RETURNING id`, [id, version]);
  if (!rows.length) return conflict(id);
  await (await db()).query(`DELETE FROM newsletter_campaign_events WHERE campaign_id = $1`, [id]);
  return { ok: true };
}

// ── test email ─────────────────────────────────────────────────────────────────────────────────────────────────────
export type TestOutcome = { ok: true; outcome: 'simulated' | 'accepted'; recipients: number; message: string } | Fail;
export async function sendTest(id: string, version: number, opKey: string): Promise<TestOutcome> {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(opKey)) return fail(400, 'The request was incomplete. Reload and try again.');
  const gate = testDelivery();
  if (!gate.ok) return fail(503, `Test email unavailable: ${gate.reason}`, { code: 'unavailable' });
  const c = await getCampaign(id);
  if (!c) return fail(404, 'This issue no longer exists.');
  if (c.status === 'draft' && c.version !== version) return conflict(id);
  const q = await db();
  // One row per operation: a repeated click (same opKey) reports the first result and sends nothing more.
  const claimed = await q.query(`INSERT INTO newsletter_test_sends (op_key, campaign_id, version, recipients, outcome) VALUES ($1, $2, $3, $4, 'pending') ON CONFLICT DO NOTHING RETURNING op_key`,
    [opKey, id, c.version, gate.recipients!.length]);
  if (!claimed.length) {
    const [prev] = await q.query<{ outcome: string; recipients: number }>(`SELECT outcome, recipients FROM newsletter_test_sends WHERE op_key = $1`, [opKey]);
    if (prev?.outcome === 'simulated' || prev?.outcome === 'accepted') return { ok: true, outcome: prev.outcome as any, recipients: prev.recipients, message: testMessage(prev.outcome, prev.recipients) };
    return fail(409, 'This test email is already being sent. Wait a moment.');
  }
  const mail = renderIssue(await snapshotFor(c, gate.cfg), 'test');
  const p = provider(gate.cfg);
  const ids: string[] = [];
  try {
    for (const [i, to] of gate.recipients!.entries()) {
      ids.push((await p.sendTransactional({ to, ...mail, idempotencyKey: `jp-nl-test-${opKey}-${i}`, tag: 'newsletter_test' })).id);
    }
  } catch (err) {
    const code = err instanceof ProviderError ? err.code : 'send:unexpected';
    await q.query(`UPDATE newsletter_test_sends SET outcome = 'failed', provider_ids = $2 WHERE op_key = $1`, [opKey, ids]);
    await event(id, 'test-failed', `Test email not accepted (${code}).`);
    return fail(502, `The test email wasn’t accepted (${code}). Try again in a moment.`);
  }
  const outcome = gate.cfg.provider === 'fake' ? 'simulated' : 'accepted';
  await q.query(`UPDATE newsletter_test_sends SET outcome = $2, provider_ids = $3 WHERE op_key = $1`, [opKey, outcome, ids]);
  await event(id, `test-${outcome}`, testMessage(outcome, ids.length));
  return { ok: true, outcome, recipients: ids.length, message: testMessage(outcome, ids.length) };
}
const testMessage = (outcome: string, n: number) => outcome === 'simulated'
  ? `Test email simulated for ${n} test inbox${n === 1 ? '' : 'es'} (test mail on this computer — nothing was sent).`
  : `Test email accepted by Resend for ${n} test inbox${n === 1 ? '' : 'es'}. Acceptance isn’t delivery: check the inbox to confirm it arrived.`;

// ── send / schedule ────────────────────────────────────────────────────────────────────────────────────────────────
export interface SendInput { version: number; storyVersion: number; mode: 'now' | 'schedule'; date?: string; time?: string; offset?: number; zone?: string }

/** Validation shared by the confirmation dialog and the final send (the dialog shows exactly what the server accepted). */
export async function checkSend(id: string, input: SendInput) {
  const gate = campaignDelivery();
  if (!gate.ok) return fail(503, gate.reason, { code: 'delivery-off' });
  const c = await getCampaign(id);
  if (!c) return fail(404, 'This issue no longer exists.');
  if (c.status !== 'draft') return fail(409, 'This issue is already being sent or has been sent.', { code: 'not-draft' });
  if (c.version !== input.version) return conflict(id);
  if (c.story_version !== input.storyVersion) return fail(409, 'The story revision for this issue changed. Review it again.', { code: 'story-changed' });
  const story = await publishedStory(c.story_id);
  if (!story) return fail(409, 'The story is no longer published, so it can’t be sent. Publish it again first.', { code: 'story-unpublished' });
  const topicId = gate.cfg.topics[c.collection];
  if (!topicId) return fail(409, 'No audience is configured for this collection.', { code: 'no-topic' });
  let timing: { mode: 'now' } | { mode: 'schedule'; at: string; local: string; zone: string; label: string };
  if (input.mode === 'schedule') {
    if (!previewSchedulingAllowed(gate.cfg)) return fail(409, 'Scheduling is off for test sending on this preview: the test audience can’t be guaranteed to stay test-only until the scheduled time. Use Send now, or allow it with NEWSLETTER_PREVIEW_SCHEDULING once the test segment is isolated.', { code: 'schedule-off' });
    const r = resolveSchedule(input.date ?? '', input.time ?? '', input.zone || DEFAULT_ZONE, input.offset);
    if (!r.ok) return fail(422, r.error, { code: r.code, fields: { schedule: [r.error] }, options: 'options' in r ? r.options : undefined });
    timing = { mode: 'schedule', at: r.at, local: r.local, zone: r.zone, label: r.label };
  } else if (input.mode === 'now') timing = { mode: 'now' };
  else return fail(422, 'Choose Send now or Schedule.');
  return { ok: true as const, c, gate, story, topicId, timing, newerStory: story.version !== c.story_version };
}

/** Explicitly confirmed send or schedule. */
export async function approveAndSend(id: string, input: SendInput, actor: string) {
  const chk = await checkSend(id, input);
  if (!chk.ok) return chk;
  const { c, gate, topicId, timing } = chk;
  const p = provider(gate.cfg);
  // Preview safety: every address in the target segment must be on the allowlist (and the segment can't be empty).
  if (gate.cfg.allowlist || gate.cfg.provider === 'fake') {
    let emails: string[];
    try { emails = await p.segmentContacts(gate.cfg.segmentId); }
    catch (err) { return fail(503, `Couldn’t check the audience before sending (${err instanceof ProviderError ? err.code : 'error'}). Nothing was sent.`, { code: 'audience-unknown' }); }
    if (!emails.length) return fail(409, 'The audience is empty: nobody has subscribed yet. Nothing was sent.', { code: 'empty' });
    const outside = gate.cfg.allowlist ? emails.filter((e) => !recipientAllowed(gate.cfg, e)).length : 0;
    if (outside) return fail(409, `The audience contains ${outside} address${outside === 1 ? '' : 'es'} outside this preview’s test allowlist, so nothing was sent. Use a dedicated test segment.`, { code: 'allowlist' });
  }
  const snapshot = await snapshotFor(c, gate.cfg);
  const opId = randomUUID();
  const q = await db();
  const rows = await q.query(
    `WITH story AS (
       UPDATE content_documents SET newsletter_holds = array_append(newsletter_holds, $1)
       WHERE kind = 'story' AND id = $2 AND published IS NOT NULL AND NOT ($1 = ANY(newsletter_holds))
         AND EXISTS (SELECT 1 FROM newsletter_campaigns WHERE id = $1 AND status = 'draft' AND version = $3 AND (op_id IS NULL OR op_until < now()))
       RETURNING id),
     c AS (
       UPDATE newsletter_campaigns SET status = 'sending', phase = 'approved', snapshot = $4::jsonb, send_mode = $5, scheduled_at = $6::timestamptz,
         schedule_zone = $7, schedule_local = $8, attempt = attempt + 1, provider_name = ref || '#' || (attempt + 1), broadcast_id = NULL,
         provider_status = NULL, review_reason = NULL, op_id = $9, op_until = now() + make_interval(secs => $10), approved_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'draft' AND version = $3 AND (op_id IS NULL OR op_until < now()) AND EXISTS (SELECT 1 FROM story)
       RETURNING ${COLS})
     SELECT * FROM c`,
    [c.id, c.story_id, c.version, JSON.stringify(snapshot), timing.mode, timing.mode === 'schedule' ? timing.at : null,
      timing.mode === 'schedule' ? timing.zone : null, timing.mode === 'schedule' ? timing.local : null, opId, LEASE_SECONDS]);
  if (!rows.length) {
    await repairHold(c.id, c.story_id);
    const story = await publishedStory(c.story_id);
    if (!story) return fail(409, 'The story was unpublished, so this issue can’t be sent. Nothing was sent.', { code: 'story-unpublished' });
    const now = await getCampaign(id);
    if (now && now.status !== 'draft') return fail(409, 'This issue is already being sent (another tab or a second click).', { code: 'not-draft' });
    return conflict(id);
  }
  const approved = row(rows[0]);
  await event(id, 'approved', `${actor} approved “${snapshot.subject}” for ${snapshot.collectionLabel}, story revision ${snapshot.storyVersion}, ${timing.mode === 'now' ? 'to send now' : `scheduled for ${timing.label}`}.`);
  return deliver(approved, opId, gate.cfg, topicId);
}

/** Continue a paused issue (Resend didn't take it yet) with the same snapshot. */
export async function continueSending(id: string) {
  const gate = campaignDelivery();
  if (!gate.ok) return fail(503, gate.reason, { code: 'delivery-off' });
  const c = await claim(id, ['paused']);
  if (!c.ok) return c;
  if (c.campaign.send_mode === 'schedule' && Date.parse(c.campaign.scheduled_at!) < Date.now() + 60_000) {
    await releaseOp(id, c.opId);
    return fail(409, 'The scheduled time has passed. Go back to draft to choose a new time.', { code: 'schedule-passed' });
  }
  return deliver(c.campaign, c.opId, gate.cfg, gate.cfg.topics[c.campaign.collection]);
}

async function claim(id: string, statuses: string[]): Promise<{ ok: true; campaign: Campaign; opId: string } | Fail> {
  const opId = randomUUID();
  const rows = await (await db()).query(
    `UPDATE newsletter_campaigns SET op_id = $2, op_until = now() + make_interval(secs => $4), updated_at = now()
     WHERE id = $1 AND status = ANY($3::text[]) AND (op_id IS NULL OR op_until < now()) RETURNING ${COLS}`, [id, opId, statuses, LEASE_SECONDS]);
  if (rows.length) return { ok: true, campaign: row(rows[0]), opId };
  const c = await getCampaign(id);
  if (!c) return fail(404, 'This issue no longer exists.');
  if (c.op_live) return fail(409, 'Another action on this issue is still running. Wait a moment, then refresh.', { code: 'busy' });
  return fail(409, `This can’t be done while the issue is “${STATUS_LABEL[c.status] ?? c.status}”.`, { code: 'state' });
}
async function releaseOp(id: string, opId: string) {
  await (await db()).query(`UPDATE newsletter_campaigns SET op_id = NULL, op_until = NULL WHERE id = $1 AND op_id = $2`, [id, opId]);
}
async function update(id: string, opId: string, set: Record<string, unknown>) {
  const keys = Object.keys(set);
  const sql = keys.map((k, i) => `${k} = $${i + 3}${k === 'snapshot' ? '::jsonb' : ''}`).join(', ');
  const rows = await (await db()).query(`UPDATE newsletter_campaigns SET ${sql}, updated_at = now() WHERE id = $1 AND op_id = $2 RETURNING ${COLS}`, [id, opId, ...keys.map((k) => set[k])]);
  if (!rows.length) throw new Error('lost the operation claim');
  return row(rows[0]);
}
async function releaseHold(id: string, storyId: string) {
  await (await db()).query(`UPDATE content_documents SET newsletter_holds = array_remove(newsletter_holds, $1) WHERE kind = 'story' AND id = $2 AND $1 = ANY(newsletter_holds)`, [id, storyId]);
}
/** Removes a hold that no active issue needs (e.g. a claim statement whose campaign update lost a race). */
async function repairHold(id: string, storyId: string) {
  await (await db()).query(
    `UPDATE content_documents SET newsletter_holds = array_remove(newsletter_holds, $1) WHERE kind = 'story' AND id = $2 AND $1 = ANY(newsletter_holds)
       AND NOT EXISTS (SELECT 1 FROM newsletter_campaigns WHERE id = $1 AND status = ANY($3::text[]))`, [id, storyId, [...ACTIVE]]);
}

type Outcome = { ok: true; campaign: Campaign; message: string; kind: 'ok' | 'warn' | 'error' };
const done = async (c: Campaign, message: string, kind: Outcome['kind'] = 'ok'): Promise<Outcome> => ({ ok: true, campaign: (await getCampaign(c.id))!, message, kind });

/** Create the provider draft (once), save its id, then send or schedule it. */
async function deliver(c: Campaign, opId: string, cfg: NewsletterConfig, topicId: string): Promise<Outcome | Fail> {
  const p = provider(cfg);
  try {
    if (!c.broadcast_id) {
      const live = renderIssue(c.snapshot!, 'live');
      try {
        const bid = await p.createBroadcast({ name: c.provider_name!, segmentId: cfg.segmentId, topicId, subject: live.subject, previewText: c.snapshot!.previewText, html: live.html, text: live.text });
        c = await update(c.id, opId, { broadcast_id: bid, phase: 'created', provider_status: 'draft', provider_checked_at: new Date().toISOString() });
        await event(c.id, 'provider-draft', `Resend draft created (${c.provider_name}).`);
      } catch (err) {
        const found = await findByName(p, c.provider_name!);
        if (found.kind === 'one') {
          c = await update(c.id, opId, { broadcast_id: found.b.id, phase: 'created', provider_status: found.b.status, provider_checked_at: new Date().toISOString() });
          await event(c.id, 'provider-draft', `Reply was lost, but the Resend draft ${c.provider_name} was found and kept.`);
          if (found.b.status !== 'draft') return finishWith(c, opId, found.b);
        } else if (found.kind === 'none') {
          c = await update(c.id, opId, { status: 'paused', phase: 'approved', op_id: null, op_until: null });
          await event(c.id, 'paused', `Resend didn’t create the issue (${code(err)}); nothing exists there.`);
          return done(c, 'Resend didn’t take the issue, and nothing was created there. Nothing was sent. Press Continue sending to try again, or go back to draft.', 'warn');
        } else return review(c, opId, found.kind === 'many' ? `Resend has ${found.n} issues named ${c.provider_name}. Delete the extra draft in Resend, then press Refresh status.` : `Couldn’t check whether Resend created the issue (${code(err)}). Press Refresh status before doing anything else.`);
      }
    }
    if (c.send_mode === 'schedule' && Date.parse(c.scheduled_at!) < Date.now() + 60_000) {
      c = await update(c.id, opId, { status: 'paused', op_id: null, op_until: null });
      return done(c, 'The scheduled time has passed before Resend accepted it. Nothing was sent. Go back to draft to choose a new time.', 'warn');
    }
    c = await update(c.id, opId, { phase: 'submitted' });
    await event(c.id, 'submitted', c.send_mode === 'schedule' ? 'Asked Resend to schedule the issue.' : 'Asked Resend to send the issue now.');
    try {
      await p.sendBroadcast(c.broadcast_id!, c.send_mode === 'schedule' ? c.scheduled_at! : undefined);
    } catch (err) {
      // Never a new Broadcast: look at the one we have.
      let b: BroadcastInfo;
      try { b = await p.getBroadcast(c.broadcast_id!); }
      catch { return review(c, opId, `Couldn’t confirm whether Resend accepted the send (${code(err)}). Press Refresh status before doing anything else.`); }
      if (b.status === 'draft') {
        c = await update(c.id, opId, { status: 'paused', phase: 'created', provider_status: 'draft', provider_checked_at: new Date().toISOString(), op_id: null, op_until: null });
        await event(c.id, 'paused', `Resend didn’t accept the send (${code(err)}); the issue is still a draft there.`);
        return done(c, 'Resend didn’t accept the send, and the issue is still a draft there. Nothing was sent. Press Continue sending to try again, or go back to draft.', 'warn');
      }
      return finishWith(c, opId, b);
    }
    // Accepted (2xx). If Resend's read still shows "draft" for a moment, trust the accepted send rather than pausing.
    const expected = c.send_mode === 'schedule' ? 'scheduled' : 'queued';
    const b = await p.getBroadcast(c.broadcast_id!).catch(() => ({ id: c.broadcast_id!, name: c.provider_name!, status: expected, scheduledAt: c.scheduled_at, sentAt: null }));
    return finishWith(c, opId, b.status === 'draft' ? { ...b, status: expected } : b);
  } catch (err) {
    if ((err as Error).message === 'lost the operation claim') return fail(409, 'Another action took over this issue. Refresh the page.', { code: 'busy' });
    return review(c, opId, `Something went wrong while sending (${code(err)}). Press Refresh status before doing anything else.`);
  }
}
const code = (err: unknown) => (err instanceof ProviderError ? err.code : (err as Error)?.message?.slice(0, 60) ?? 'error');

async function findByName(p: ReturnType<typeof provider>, name: string): Promise<{ kind: 'one'; b: BroadcastInfo } | { kind: 'none' } | { kind: 'many'; n: number } | { kind: 'unknown' }> {
  try {
    const hits = (await p.listBroadcasts()).filter((b) => b.name === name);
    return hits.length === 1 ? { kind: 'one', b: hits[0] } : hits.length ? { kind: 'many', n: hits.length } : { kind: 'none' };
  } catch { return { kind: 'unknown' }; }
}
async function review(c: Campaign, opId: string, reason: string): Promise<Outcome> {
  c = await update(c.id, opId, { status: 'needs_review', review_reason: reason, op_id: null, op_until: null }).catch(() => c);
  await event(c.id, 'needs-review', reason);
  return done(c, reason, 'error');
}

/** Map Resend's state onto the issue, release holds only on verified sent/canceled, and end the operation. */
async function finishWith(c: Campaign, opId: string, b: BroadcastInfo, context: 'send' | 'refresh' | 'cancel' = 'send'): Promise<Outcome> {
  const now = new Date().toISOString();
  const base = { provider_status: b.status, provider_checked_at: now, review_reason: null, op_id: null, op_until: null };
  switch (b.status) {
    case 'scheduled': {
      c = await update(c.id, opId, { ...base, status: 'scheduled', phase: null, scheduled_at: b.scheduledAt ? new Date(b.scheduledAt).toISOString() : c.scheduled_at });
      if (context !== 'refresh') await event(c.id, 'scheduled', `Scheduled at Resend for ${describe(Date.parse(c.scheduled_at!), c.schedule_zone ?? DEFAULT_ZONE)}.`);
      return done(c, `Scheduled for ${describe(Date.parse(c.scheduled_at!), c.schedule_zone ?? DEFAULT_ZONE)}. Resend sends it then to readers who chose ${c.snapshot?.collectionLabel}.`);
    }
    case 'queued': case 'sending': {
      const was = c.status;
      c = await update(c.id, opId, { ...base, status: 'queued', phase: null });
      if (was !== 'queued') await event(c.id, 'queued', 'Resend is sending the issue.');
      return done(c, `Resend is sending the issue to readers who chose ${c.snapshot?.collectionLabel}.`);
    }
    case 'sent': {
      const was = c.status;
      c = await update(c.id, opId, { ...base, status: 'sent', phase: null, sent_at: b.sentAt ? new Date(b.sentAt).toISOString() : now });
      await releaseHold(c.id, c.story_id);
      if (was !== 'sent') await event(c.id, 'sent', 'Resend reports the issue as sent.');
      return done(c, 'Sent. Readers who chose this collection have been emailed by Resend.');
    }
    case 'canceled': {
      c = await update(c.id, opId, { ...base, status: 'canceled', phase: null });
      await releaseHold(c.id, c.story_id);
      await event(c.id, 'canceled', 'Resend stopped sending. Emails that already went out can’t be recalled.');
      return done(c, 'Sending was stopped. Some readers may already have received it — emails that were sent can’t be recalled.', 'warn');
    }
    case 'draft': {
      // Resend holds it as an unsent draft (send not accepted, or the schedule was canceled in Resend's dashboard).
      c = await update(c.id, opId, { ...base, status: 'paused', phase: 'created' });
      await event(c.id, 'paused', 'Resend shows the issue as an unsent draft.');
      return done(c, 'Resend shows the issue as an unsent draft: nothing has been sent. Continue sending, or go back to draft.', 'warn');
    }
    default:
      return review(c, opId, `Resend reports an unexpected status “${b.status}”. Check the issue in Resend, then press Refresh status.`);
  }
}

/** Read the provider's state (never sends). Also resolves a lost create by its unique name. */
export async function refreshStatus(id: string) {
  const cfg = providerSettings();
  if (!cfg.ready) return fail(503, 'Newsletter sending isn’t set up on this site, so the status can’t be checked.', { code: 'delivery-off' });
  const c0 = await claim(id, ['sending', 'paused', 'scheduled', 'queued', 'needs_review']);
  if (!c0.ok) return c0;
  let c = c0.campaign;
  const p = provider(cfg);
  if (!c.broadcast_id) {
    const found = await findByName(p, c.provider_name!);
    if (found.kind === 'one') {
      c = await update(c.id, c0.opId, { broadcast_id: found.b.id, phase: 'created' });
      return finishWith(c, c0.opId, found.b, 'refresh');
    }
    if (found.kind === 'none') {
      c = await update(c.id, c0.opId, { status: 'paused', phase: 'approved', review_reason: null, op_id: null, op_until: null });
      return done(c, 'Nothing for this issue exists at Resend: nothing was sent. Continue sending, or go back to draft.', 'warn');
    }
    return review(c, c0.opId, found.kind === 'many' ? `Resend has ${found.n} issues named ${c.provider_name}. Delete the extra draft in Resend, then press Refresh status.` : 'Couldn’t reach Resend to check. Try Refresh status again in a moment.');
  }
  let b: BroadcastInfo;
  try { b = await p.getBroadcast(c.broadcast_id); }
  catch (err) {
    if (c.status === 'needs_review') { await releaseOp(c.id, c0.opId); return fail(502, `Still couldn’t reach Resend (${code(err)}). Nothing was changed.`); }
    await releaseOp(c.id, c0.opId);
    return fail(502, `Couldn’t reach Resend to check the status (${code(err)}). The issue is unchanged — try again in a moment.`);
  }
  if (b.status === 'draft' && c.status === 'paused') { await update(c.id, c0.opId, { provider_status: 'draft', provider_checked_at: new Date().toISOString(), op_id: null, op_until: null }); return done(c, 'Resend still has it as an unsent draft. Nothing has been sent.', 'warn'); }
  return finishWith(c, c0.opId, b, 'refresh');
}

/** Cancel a scheduled or queued issue, then verify at Resend before releasing anything. */
export async function cancelCampaign(id: string, actor: string) {
  const gate = campaignDelivery();
  if (!gate.ok) return fail(503, gate.reason, { code: 'delivery-off' });
  const c0 = await claim(id, ['scheduled', 'queued']);
  if (!c0.ok) return c0;
  let c = c0.campaign;
  const p = provider(gate.cfg);
  let callError: unknown;
  try { await p.cancelBroadcast(c.broadcast_id!); } catch (err) { callError = err; }
  let b: BroadcastInfo;
  try { b = await p.getBroadcast(c.broadcast_id!); }
  catch { return review(c, c0.opId, `Couldn’t confirm the cancellation with Resend (${callError ? code(callError) : 'no status'}). Press Refresh status.`); }
  if (b.status === 'draft' && c.status === 'scheduled') {
    // Verified: the schedule is off and nothing was sent. Back to an editable draft; the story hold is released.
    const rows = await (await db()).query(
      `UPDATE newsletter_campaigns SET status = 'draft', phase = NULL, snapshot = NULL, send_mode = NULL, scheduled_at = NULL, schedule_local = NULL,
         previous_broadcasts = array_append(previous_broadcasts, broadcast_id), broadcast_id = NULL, provider_status = 'draft', provider_checked_at = now(),
         op_id = NULL, op_until = NULL, version = version + 1, updated_at = now()
       WHERE id = $1 AND op_id = $2 RETURNING ${COLS}`, [id, c0.opId]);
    await releaseHold(id, c.story_id);
    await event(id, 'schedule-canceled', `${actor} canceled the schedule; Resend confirmed nothing was sent. The issue is a draft again.`);
    return { ok: true as const, campaign: row(rows[0]), message: 'Schedule canceled — Resend confirmed nothing was sent. The issue is a draft again; you can edit and reschedule it.', kind: 'ok' as const };
  }
  if (callError && (b.status === 'scheduled' || b.status === 'queued')) {
    await update(c.id, c0.opId, { provider_status: b.status, provider_checked_at: new Date().toISOString(), op_id: null, op_until: null });
    return fail(502, `Resend didn’t accept the cancellation (${code(callError)}); the issue is still ${b.status}. Try again.`);
  }
  return finishWith(c, c0.opId, b, 'cancel');
}

/** A paused issue (not with Resend, or only an unsent draft there) goes back to an editable draft; the hold is released. */
export async function backToDraft(id: string, actor: string) {
  const c0 = await claim(id, ['paused']);
  if (!c0.ok) return c0;
  const c = c0.campaign;
  const cfg = providerSettings();
  if (c.broadcast_id && cfg.ready) {
    try {
      const b = await provider(cfg).getBroadcast(c.broadcast_id);
      if (b.status !== 'draft') return finishWith(c, c0.opId, b, 'refresh');
    } catch (err) { await releaseOp(id, c0.opId); return fail(502, `Couldn’t confirm with Resend that nothing is scheduled (${code(err)}). Try again.`); }
  }
  const rows = await (await db()).query(
    `UPDATE newsletter_campaigns SET status = 'draft', phase = NULL, snapshot = NULL, send_mode = NULL, scheduled_at = NULL, schedule_local = NULL,
       previous_broadcasts = CASE WHEN broadcast_id IS NULL THEN previous_broadcasts ELSE array_append(previous_broadcasts, broadcast_id) END,
       broadcast_id = NULL, op_id = NULL, op_until = NULL, version = version + 1, updated_at = now()
     WHERE id = $1 AND op_id = $2 RETURNING ${COLS}`, [id, c0.opId]);
  await releaseHold(id, c.story_id);
  await event(id, 'back-to-draft', `${actor} took the issue back to draft. Nothing was sent.`);
  return { ok: true as const, campaign: row(rows[0]), message: 'Back to draft. Nothing was sent.', kind: 'ok' as const };
}

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', sending: 'Handing to Resend…', paused: 'Not sent — your decision needed', scheduled: 'Scheduled', queued: 'Sending', sent: 'Sent', canceled: 'Stopped', needs_review: 'Needs review',
};

/** Shown in the Studio: what this deployment can do right now. */
export function deliveryStatus() {
  const cfg = providerSettings();
  const test = testDelivery(), send = campaignDelivery();
  return {
    provider: cfg.ready ? cfg.provider : null,
    simulated: cfg.ready && cfg.provider === 'fake',
    test: test.ok ? { ok: true, inboxes: test.recipients!.length } : { ok: false, reason: test.reason },
    send: send.ok ? { ok: true, scheduling: previewSchedulingAllowed(send.cfg), allowlist: !!send.cfg.allowlist } : { ok: false, reason: send.reason },
  };
}

/** Everything the composer needs about one issue (JSON for the Studio page and API). */
export async function composerState(id: string) {
  const c = await getCampaign(id);
  if (!c) return undefined;
  const story = await publishedStory(c.story_id);
  return {
    campaign: c,
    statusLabel: STATUS_LABEL[c.status] ?? c.status,
    scheduleLabel: c.scheduled_at ? describe(Date.parse(c.scheduled_at), c.schedule_zone ?? DEFAULT_ZONE) : null,
    story: { published: !!story, currentVersion: story?.version ?? null, current: story ? { title: story.title, excerpt: story.excerpt, slug: story.slug, mainImage: story.mainImage, collection: story.collection } : null },
    events: await events(id),
    delivery: deliveryStatus(),
  };
}
