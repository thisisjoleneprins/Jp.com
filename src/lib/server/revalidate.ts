/**
 * Refresh the cached public pages after a publish or unpublish. On Vercel, story pages are ISR-cached and
 * regenerated on demand with the bypass token (Vercel's documented on-demand revalidation). Locally the Node
 * server renders every request fresh, so nothing needs refreshing.
 */
import { getSecret } from 'astro:env/server';

export interface RefreshResult { mode: 'local' | 'vercel'; refreshed: number; failed: string[]; checkedAt: string }

export function affectedPaths(changedSlug: string, publishedSlugs: string[]): string[] {
  const slugs = [...new Set([changedSlug, ...publishedSlugs])];
  // Every article shows "More stories", so every published article is affected by a publish/unpublish.
  return ['/', '/blog', '/blog/', '/search-index.json', ...slugs.flatMap((s) => [`/blog/${s}`, `/blog/${s}/`])];
}

export async function refreshPublicPages(origin: string, paths: string[]): Promise<RefreshResult> {
  const checkedAt = new Date().toISOString();
  if (!process.env.VERCEL) return { mode: 'local', refreshed: paths.length, failed: [], checkedAt };
  const token = getSecret('ISR_BYPASS_TOKEN');
  if (!token) return { mode: 'vercel', refreshed: 0, failed: paths, checkedAt };
  const headers: Record<string, string> = { 'x-prerender-revalidate': token };
  const protectionBypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (protectionBypass) headers['x-vercel-protection-bypass'] = protectionBypass;
  const failed: string[] = [];
  let refreshed = 0;
  const queue = [...paths];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        const res = await fetch(new URL(p, origin), { method: 'HEAD', headers, redirect: 'manual', signal: AbortSignal.timeout(15000) });
        if (res.ok || res.status === 404 || res.status === 308) refreshed++; else failed.push(`${p} (${res.status})`);
      } catch (err) { failed.push(`${p} (${(err as Error).name})`); }
    }
  }));
  return { mode: 'vercel', refreshed, failed, checkedAt };
}
