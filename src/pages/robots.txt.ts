import type { APIRoute } from 'astro';
import { getSettings } from '../lib/content';
import { indexingOpen } from '../lib/server/indexing';

/** robots.txt behind the indexing release gate (6B). Closed (previews, local, before release): disallow
 *  everything. Open (production with SITE_INDEXING=on): public pages allowed, private areas kept out. */
export const prerender = false;

export const GET: APIRoute = async () => {
  const body = indexingOpen()
    ? ['User-agent: *', 'Disallow: /studio', 'Disallow: /api/', 'Disallow: /newsletter/', '', `Sitemap: ${new URL('/sitemap.xml', (await getSettings()).siteUrl).href}`, '']
    : ['User-agent: *', 'Disallow: /', ''];
  return new Response(body.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
