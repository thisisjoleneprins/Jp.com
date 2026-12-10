import type { APIRoute } from 'astro';
import { guardApi, markPrivate } from '../../../../lib/server/auth';
import { createStory } from '../../../../lib/server/studio-stories';
export const prerender = false;

/** Create a draft story (form post from /studio/stories/new, or JSON). */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx);
  const isForm = (ctx.request.headers.get('content-type') ?? '').includes('form');
  if (owner instanceof Response) return isForm ? see(owner.status === 401 ? '/studio/login?next=/studio/stories/new' : '/studio/stories/new?error=Request+refused') : owner;
  const input = isForm ? Object.fromEntries((await ctx.request.formData()).entries()) : await ctx.request.json().catch(() => ({}));
  const r = await createStory({ title: String(input.title ?? ''), collection: String(input.collection ?? '') }, owner.email);
  if (isForm) return r.ok ? see(`/studio/stories/${r.id}?created`) : see(`/studio/stories/new?error=${encodeURIComponent(r.error + ' ' + Object.values(r.fields ?? {}).flat().join(' '))}`);
  const headers = new Headers({ 'Content-Type': 'application/json' }); markPrivate(headers);
  return new Response(JSON.stringify(r), { status: r.ok ? 201 : r.status, headers });
};

function see(location: string) {
  const headers = new Headers({ Location: location }); markPrivate(headers);
  return new Response(null, { status: 303, headers });
}
