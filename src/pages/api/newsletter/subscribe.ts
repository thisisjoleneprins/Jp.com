import type { APIRoute } from 'astro';
import { subscribe } from '../../../lib/server/newsletter/service';
import { reply, clientAddress, sameOrigin } from '../../../lib/server/newsletter/http';
export const prerender = false;

/** Footer sign-up (Phase 5A). Generic outcome; the address is never echoed back or logged. */
export const POST: APIRoute = async (ctx) => {
  if (!sameOrigin(ctx)) return reply(ctx, 'invalid', 403);
  let form: FormData;
  try { form = await ctx.request.formData(); } catch { return reply(ctx, 'invalid', 400); }
  try {
    const r = await subscribe({
      email: String(form.get('email') ?? '').slice(0, 320),
      collections: form.getAll('collection').map(String).slice(0, 4),
      consentVersion: String(form.get('consent_version') ?? '').slice(0, 40),
      honeypot: String(form.get('website') ?? '').slice(0, 200),
      ip: clientAddress(ctx), origin: ctx.url.origin,
    });
    return reply(ctx, r.code, r.status);
  } catch (err) {
    console.error('newsletter sign-up error:', (err as Error).message);
    return reply(ctx, 'send-failed', 500);
  }
};
