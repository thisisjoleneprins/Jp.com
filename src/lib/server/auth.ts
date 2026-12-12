/**
 * Studio owner access (milestone 3A). One configured owner (STUDIO_OWNER_EMAIL + STUDIO_OWNER_PASSWORD_HASH).
 * Pattern follows the Osman Studio (generic failure message, throttled sign-in, guard on every Studio page and
 * write, HttpOnly SameSite=Lax cookie), with server-side sessions so sign-out and expiry are real.
 */
import type { APIContext, AstroGlobal } from 'astro';
import { getSecret } from 'astro:env/server';
import { createHash, randomBytes } from 'node:crypto';
import { db } from './db';
import { hashPassword, verifyPassword } from './password';

type Ctx = Pick<APIContext, 'request' | 'cookies' | 'url'> & { clientAddress?: string };

export const COOKIE = 'jp_studio';
export const SESSION_HOURS = 24 * 7;
// Per address+email, per address, and per email regardless of address (an address header can be forged off Vercel).
const FAILS_PER_ACCOUNT = 5, FAILS_PER_ADDRESS = 20, FAILS_PER_EMAIL = 30, WINDOW_MINUTES = 10;
export const SIGN_IN_FAILED = 'That email or password doesn’t match.';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function ownerConfig() {
  const email = getSecret('STUDIO_OWNER_EMAIL')?.trim().toLowerCase();
  const hash = getSecret('STUDIO_OWNER_PASSWORD_HASH')?.trim();
  if (!email || !hash) return undefined;
  // Changing the owner email or password changes the key, which ends every existing session.
  return { email, hash, key: sha256(`${email}\n${hash}`) };
}

let dummyHash: Promise<string> | undefined; // equalises timing when the email is wrong

function address(ctx: Ctx): string {
  const fwd = ctx.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  try { return fwd || ctx.clientAddress || 'unknown'; } catch { return fwd || 'unknown'; }
}

export type SignInResult = { ok: true } | { ok: false; error: string; status: number };

export async function signIn(ctx: Ctx, emailInput: string, password: string): Promise<SignInResult> {
  const owner = ownerConfig();
  if (!owner) return { ok: false, status: 503, error: 'The Studio has no owner account configured yet. See README → Studio.' };
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) return { ok: false, status: 400, error: 'Enter your email and password.' };
  const q = await db();
  const ip = address(ctx);
  const accountKey = `acct:${sha256(`${ip}\n${email}`)}`, addressKey = `addr:${sha256(ip)}`, emailKey = `mail:${sha256(email)}`;
  const [{ acct, addr, mail }] = await q.query<{ acct: number; addr: number; mail: number }>(
    `SELECT count(*) FILTER (WHERE key = $1)::int AS acct, count(*) FILTER (WHERE key = $2)::int AS addr, count(*) FILTER (WHERE key = $3)::int AS mail
     FROM studio_login_failures WHERE key IN ($1, $2, $3) AND attempted_at > now() - make_interval(mins => $4)`,
    [accountKey, addressKey, emailKey, WINDOW_MINUTES],
  );
  if (acct >= FAILS_PER_ACCOUNT || addr >= FAILS_PER_ADDRESS || mail >= FAILS_PER_EMAIL)
    return { ok: false, status: 429, error: `Too many attempts. Please wait ${WINDOW_MINUTES} minutes and try again.` };

  const emailMatches = email === owner.email;
  const passwordMatches = emailMatches
    ? await verifyPassword(password, owner.hash)
    : (await verifyPassword(password, await (dummyHash ??= hashPassword(randomBytes(12).toString('hex')))), false);
  if (!emailMatches || !passwordMatches) {
    await q.query(`INSERT INTO studio_login_failures (key) VALUES ($1), ($2), ($3)`, [accountKey, addressKey, emailKey]);
    return { ok: false, status: 401, error: SIGN_IN_FAILED };
  }
  await q.query(`DELETE FROM studio_login_failures WHERE key = $1 OR attempted_at < now() - interval '1 day'`, [accountKey]);
  await q.query(`DELETE FROM studio_sessions WHERE expires_at < now()`);
  const token = randomBytes(32).toString('base64url');
  await q.query(
    `INSERT INTO studio_sessions (token_hash, owner_key, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3))`,
    [sha256(token), owner.key, SESSION_HOURS],
  );
  ctx.cookies.set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_HOURS * 3600, secure: ctx.url.protocol === 'https:',
  });
  return { ok: true };
}

export async function signOut(ctx: Ctx): Promise<void> {
  const token = ctx.cookies.get(COOKIE)?.value;
  if (token) await (await db()).query(`DELETE FROM studio_sessions WHERE token_hash = $1`, [sha256(token)]);
  ctx.cookies.delete(COOKIE, { path: '/' });
}

export interface Owner { email: string; expiresAt: string }

export async function currentOwner(ctx: Ctx): Promise<Owner | null> {
  const token = ctx.cookies.get(COOKIE)?.value;
  const owner = ownerConfig();
  if (!token || !owner) return null;
  const rows = await (await db()).query<{ expires_at: string }>(
    `UPDATE studio_sessions SET last_seen_at = now() WHERE token_hash = $1 AND owner_key = $2 AND expires_at > now() RETURNING expires_at`,
    [sha256(token), owner.key],
  );
  return rows[0] ? { email: owner.email, expiresAt: String(rows[0].expires_at) } : null;
}

/** Studio responses are private: never cached anywhere, never indexed. */
export function markPrivate(headers: Headers): void {
  headers.set('Cache-Control', 'private, no-store, max-age=0');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('X-Frame-Options', 'DENY');
}

/** Same-origin check for every state-changing request (forms and JSON fetches alike). */
export function sameOrigin(ctx: Ctx): boolean {
  const origin = ctx.request.headers.get('origin');
  return !!origin && origin === ctx.url.origin;
}

/** Guard for Studio pages: returns the owner, or a redirect to the sign-in page. */
export async function guardPage(Astro: AstroGlobal): Promise<Owner | Response> {
  markPrivate(Astro.response.headers);
  const owner = await currentOwner(Astro);
  if (owner) return owner;
  const next = Astro.url.pathname + Astro.url.search;
  // A fresh Response (Astro.redirect would drop the private headers set above): never cached, never indexed.
  const headers = new Headers({ Location: `/studio/login?next=${encodeURIComponent(next)}` });
  markPrivate(headers);
  return new Response(null, { status: 303, headers });
}

/** Guard for Studio API routes: returns the owner, or a JSON error response. */
export async function guardApi(ctx: Ctx): Promise<Owner | Response> {
  if (ctx.request.method !== 'GET' && ctx.request.method !== 'HEAD' && !sameOrigin(ctx)) return json({ error: 'Cross-site request refused.' }, 403);
  const owner = await currentOwner(ctx);
  return owner ?? json({ error: 'Your session has ended. Please sign in again.', signIn: '/studio/login' }, 401);
}

export function json(body: unknown, status = 200): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  markPrivate(headers);
  return new Response(JSON.stringify(body), { status, headers });
}

/** Only same-site, Studio-internal paths may be used as the post-sign-in destination. */
export function safeNext(value: string | null | undefined): string {
  return value && /^\/studio(\/[\w\-./?=&%]*)?$/.test(value) && !value.startsWith('//') ? value : '/studio/stories';
}
