import type { APIRoute } from 'astro';
import { sameOrigin, safeNext, signIn, markPrivate } from '../../../../lib/server/auth';
export const prerender = false;

/** Sign in (form post from /studio/login). Redirects back with a short error code on failure. */
export const POST: APIRoute = async (ctx) => {
  const back = (code: string, next = '') => {
    const u = new URL('/studio/login', ctx.url);
    u.searchParams.set('error', code); if (next) u.searchParams.set('next', next);
    return redirect(u.pathname + u.search);
  };
  if (!sameOrigin(ctx)) return back('origin');
  let form: FormData;
  try { form = await ctx.request.formData(); } catch { return back('missing'); }
  const email = String(form.get('email') ?? '').slice(0, 200);
  const password = String(form.get('password') ?? '').slice(0, 500);
  const next = safeNext(String(form.get('next') ?? ''));
  try {
    const r = await signIn(ctx, email, password);
    if (r.ok) return redirect(next);
    const code = r.status === 429 ? 'throttled' : r.status === 503 ? 'unconfigured' : r.status === 400 ? 'missing' : 'failed';
    return back(code, next);
  } catch (err) {
    console.error('studio sign-in error:', (err as Error).message);
    return back('error', next);
  }
};

function redirect(location: string) {
  const headers = new Headers({ Location: location });
  markPrivate(headers);
  return new Response(null, { status: 303, headers });
}
