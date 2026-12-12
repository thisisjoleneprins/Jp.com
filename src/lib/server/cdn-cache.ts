/**
 * Vercel CDN cache tags (Phase 6B). Two kinds of response outlive a plain path revalidation on Vercel:
 *  - a cached "not found" article (someone opened /blog/<slug> before it was published), and
 *  - a published image file, cached on the CDN through its year-long Cache-Control.
 * These responses carry a tag (story-<slug>, asset-<id>), and Studio deletes the tag when the story is
 * published/unpublished or the image is deleted, so the next visitor gets a fresh answer from the app.
 * Off Vercel (local server, tests) every function here does nothing.
 */
import { addCacheTag, dangerouslyDeleteByTag } from '@vercel/functions';

export const storyTag = (slug: string) => `story-${slug}`;
export const assetTag = (id: string) => `asset-${id}`;

/** Tag the current (ISR) response. */
export async function tagResponse(...tags: string[]): Promise<void> {
  if (!process.env.VERCEL || !tags.length) return;
  try { await addCacheTag(tags); } catch (err) { console.error('cache tag error:', (err as Error).message); }
}

/** Delete every cached response carrying these tags. Returns the tags that could not be purged. */
export async function purgeTags(tags: string[]): Promise<string[]> {
  if (!process.env.VERCEL || !tags.length) return [];
  const failed: string[] = [];
  for (let i = 0; i < tags.length; i += 16) {
    const chunk = tags.slice(i, i + 16);
    try { await dangerouslyDeleteByTag(chunk); } catch (err) { failed.push(...chunk); console.error('cache purge error:', (err as Error).message); }
  }
  return failed;
}

/** Story tags for the article paths in a refresh list (/blog/<slug> or /blog/<slug>/). */
export const storyTagsFor = (paths: string[]) =>
  [...new Set(paths.map((p) => p.match(/^\/blog\/([a-z0-9-]+)\/?$/)?.[1]).filter((s): s is string => !!s))].map(storyTag);
