/**
 * Refresh the cached public pages after a publish or unpublish. On Vercel, public pages are ISR-cached and
 * regenerated on demand with the bypass token (Vercel's documented on-demand revalidation). Locally the Node
 * server renders every request fresh, so nothing needs refreshing.
 */
import { getSecret } from 'astro:env/server';
import { db } from './db';
import { purgeTags, storyTagsFor } from './cdn-cache';

export interface RefreshResult { mode: 'local' | 'vercel'; refreshed: number; failed: string[]; checkedAt: string }

const PAGES: Record<string, string> = { home: '/', 'my-story': '/my-story', blog: '/blog', coaching: '/coaching', contact: '/contact' };
const both = (p: string) => (p === '/' ? ['/'] : [p, `${p}/`]);

async function storyPaths(extra: string[] = []): Promise<string[]> {
  const rows = await (await db()).query<{ slug: string }>(`SELECT published->>'slug' AS slug FROM content_documents WHERE kind = 'story' AND published IS NOT NULL`);
  return [...new Set([...extra, ...rows.map((r) => r.slug)])].map((s) => `/blog/${s}`);
}

/** Public paths affected by a change to these documents ("kind:id"). Site-wide kinds refresh everything. */
export async function pathsFor(changed: string[], storySlugs: string[] = []): Promise<string[]> {
  const kinds = new Set(changed.map((c) => c.split(':')[0]));
  const out = new Set<string>();
  const everything = kinds.has('settings') || kinds.has('author') || kinds.has('asset');
  if (everything) {
    for (const p of [...Object.values(PAGES), '/media', '/404', '/search-index.json', '/sitemap.xml', ...(await storyPaths(storySlugs))]) out.add(p);
  } else {
    for (const c of changed) {
      const [kind, id] = c.split(':');
      if (kind === 'page' && PAGES[id]) out.add(PAGES[id]);
      if (kind === 'gallery_pair') out.add('/');
      if (kind === 'media_entry') out.add('/media');
    }
    if (kinds.has('story')) for (const p of ['/', '/blog', '/search-index.json', '/sitemap.xml', ...(await storyPaths(storySlugs))]) out.add(p);
  }
  return [...out].flatMap((p) => (/\.(json|xml)$/.test(p) || p === '/404' ? [p] : both(p)));
}

/** Kept for the story endpoints: a story change affects home, blog, search and every article. */
export const affectedPaths = (changedSlug: string, _published?: string[]) => pathsFor(['story:x'], [changedSlug]);

export async function refreshPublicPages(origin: string, paths: string[] | Promise<string[]>): Promise<RefreshResult> {
  const list = await paths;
  const checkedAt = new Date().toISOString();
  if (!process.env.VERCEL) return { mode: 'local', refreshed: list.length, failed: [], checkedAt };
  // Drop tagged CDN/ISR copies of the affected articles first (incl. a cached "not found"), then regenerate.
  const purgeFailed = (await purgeTags(storyTagsFor(list))).map((t) => `${t} (purge)`);
  const token = getSecret('ISR_BYPASS_TOKEN');
  if (!token) return { mode: 'vercel', refreshed: 0, failed: list, checkedAt };
  const headers: Record<string, string> = { 'x-prerender-revalidate': token };
  const protectionBypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (protectionBypass) headers['x-vercel-protection-bypass'] = protectionBypass;
  const failed: string[] = [...purgeFailed];
  let refreshed = 0;
  const queue = [...list];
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
