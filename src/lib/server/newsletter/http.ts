/**
 * Response helpers for the public newsletter routes: private, uncached, unindexed. Token pages use the same-origin
 * referrer policy: the address (with its token) is never sent to another site, while the browser still sends a real
 * Origin header with the confirmation POST (with "no-referrer" it sends Origin: null and the same-origin check fails).
 */
import type { APIContext } from 'astro';
import { markPrivate, sameOrigin } from '../auth';
import { STATUS_MESSAGES, type StatusCode } from '../../newsletter';

export function noStore(headers: Headers): void {
  markPrivate(headers);
  headers.set('Referrer-Policy', 'same-origin');
}

export function clientAddress(ctx: APIContext): string {
  const fwd = ctx.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  try { return fwd || ctx.clientAddress || 'unknown'; } catch { return fwd || 'unknown'; }
}

export const wantsJson = (ctx: APIContext) => (ctx.request.headers.get('accept') ?? '').includes('application/json');

/** JSON for the footer script; a redirect to the status page for a plain form post (works without JavaScript). */
export function reply(ctx: APIContext, code: StatusCode, status: number): Response {
  const headers = new Headers();
  noStore(headers);
  if (wantsJson(ctx)) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify({ code, ...STATUS_MESSAGES[code] }), { status, headers });
  }
  headers.set('Location', `/newsletter/status?s=${code}`);
  return new Response(null, { status: 303, headers });
}

export { sameOrigin };
