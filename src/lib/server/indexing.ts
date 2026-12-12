/**
 * Release gate for search indexing (Phase 6B). Public pages may be indexed only when BOTH hold:
 *  - SITE_INDEXING is exactly "on" (set it in Vercel → Production only, at the approved 6C release), and
 *  - this is not a Vercel preview or development deployment (VERCEL_ENV must be "production" when present).
 * Everything else — previews, local runs without the flag, Studio, previews of drafts, confirmation/status and
 * error pages — stays `noindex`, and robots.txt disallows everything. Changing the flag needs a redeploy.
 */
import { getSecret } from 'astro:env/server';

export function indexingOpen(): boolean {
  if ((getSecret('SITE_INDEXING') ?? '').trim().toLowerCase() !== 'on') return false;
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv ? vercelEnv !== 'production' : !!process.env.VERCEL) return false;
  return true;
}

/** Canonical form of a public path: no trailing slash (except the home page), no query or hash. */
export function canonicalPath(pathname: string): string {
  const p = pathname.replace(/\/{2,}/g, '/');
  return p.length > 1 ? p.replace(/\/+$/, '') : '/';
}
