import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import {
  useLatestStory, sendTest, checkSend, approveAndSend, refreshStatus, cancelCampaign, continueSending, backToDraft, composerState,
} from '../../../../../lib/server/newsletter/campaigns';
export const prerender = false;

/**
 * Issue actions (owner only, same-origin, no-store):
 *  story · test · check (validate the confirmation) · send (explicitly confirmed) · status · cancel · continue · draft
 */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const id = ctx.params.id ?? '';
  const input = (await ctx.request.json().catch(() => null)) ?? {};
  const send = () => ({ version: input.version, storyVersion: input.storyVersion, mode: input.mode, date: input.date, time: input.time, offset: input.offset === undefined || input.offset === '' ? undefined : Number(input.offset), zone: input.zone });
  try {
    let r: any;
    switch (ctx.params.action) {
      case 'story': r = await useLatestStory(id, input.version); break;
      case 'test': r = await sendTest(id, input.version, String(input.opKey ?? '')); break;
      case 'check': {
        const c = await checkSend(id, send());
        r = c.ok ? { ok: true, timing: c.timing, newerStory: c.newerStory, subject: c.c.subject, story: c.c.story.title, storyVersion: c.c.story_version, collection: c.c.collection } : c;
        break;
      }
      case 'send':
        if (input.confirm !== true) return json({ error: 'Confirm the send first.' }, 400);
        r = await approveAndSend(id, send(), owner.email); break;
      case 'status': r = await refreshStatus(id); break;
      case 'cancel': r = await cancelCampaign(id, owner.email); break;
      case 'continue': r = await continueSending(id); break;
      case 'draft': r = await backToDraft(id, owner.email); break;
      default: return json({ error: 'Unknown action.' }, 404);
    }
    if (!r.ok) return json({ ...r, state: await composerState(id) }, r.status);
    return json({ ...r, state: await composerState(id) });
  } catch (err) {
    console.error('newsletter action error:', ctx.params.action, (err as Error).message);
    return json({ error: 'The database or Resend could not be reached. Nothing new was sent. Refresh the page and check the status.', state: await composerState(id).catch(() => undefined) }, 503);
  }
};
