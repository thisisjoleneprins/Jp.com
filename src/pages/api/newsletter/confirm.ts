import type { APIRoute } from 'astro';
import { confirm } from '../../../lib/server/newsletter/service';
import { reply, sameOrigin } from '../../../lib/server/newsletter/http';
export const prerender = false;

/** The explicit "Confirm subscription" action from /newsletter/confirm. The token is never put back into a URL. */
export const POST: APIRoute = async (ctx) => {
  if (!sameOrigin(ctx)) return reply(ctx, 'link-invalid', 403);
  let token = '';
  try { token = String((await ctx.request.formData()).get('token') ?? '').slice(0, 100); } catch {}
  try {
    const r = await confirm(token);
    return reply(ctx, r.code, r.status);
  } catch (err) {
    console.error('newsletter confirm error:', (err as Error).message);
    return reply(ctx, 'unavailable', 500);
  }
};
