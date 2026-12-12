import type { APIRoute } from 'astro';
import { getSettings } from '../lib/content';
import { getPublishedStories } from '../lib/stories';

/** sitemap.xml: canonical public pages and published articles only (drafts and unpublished stories never
 *  appear). Read from the database on request, cached by Vercel ISR and refreshed on every Studio publish.
 *  Served on previews too (for checking), but robots.txt only points search engines at it after the release. */
export const prerender = false;

const PUBLIC_PAGES = ['/', '/my-story', '/blog', '/coaching', '/media', '/contact'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async () => {
  const { siteUrl } = await getSettings();
  const url = (path: string, lastmod?: string) =>
    `  <url><loc>${esc(new URL(path, siteUrl).href)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
  const stories = await getPublishedStories();
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...PUBLIC_PAGES.map((p) => url(p)),
    ...stories.map((s) => url(`/blog/${s.slug}`, s.publishedAt)),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
};
