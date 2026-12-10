import type { APIRoute } from 'astro';
import { sameOrigin, signOut, markPrivate } from '../../../../lib/server/auth';
export const prerender = false;

/** Sign out: deletes the server-side session and the cookie. */
export const POST: APIRoute = async (ctx) => {
  if (sameOrigin(ctx)) await signOut(ctx);
  const headers = new Headers({ Location: '/studio/login?signed-out' });
  markPrivate(headers);
  return new Response(null, { status: 303, headers });
};
