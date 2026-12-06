/**
 * Single content access layer. Every template reads content through these functions.
 * Today they read validated JSON committed in src/content; milestone 3A swaps the
 * implementation for the Studio's durable store without touching templates.
 */
import { z } from 'astro/zod';
import * as S from './schema';

import settingsJson from '../content/site/settings.json';
import authorJson from '../content/site/author.json';
import assetsJson from '../content/assets/assets.json';
import galleryJson from '../content/gallery.json';
import mediaJson from '../content/media.json';
import homeJson from '../content/pages/home.json';
import myStoryJson from '../content/pages/my-story.json';
import blogJson from '../content/pages/blog.json';
import contactJson from '../content/pages/contact.json';
import coachingJson from '../content/pages/coaching.json';

const storyFiles = import.meta.glob<{ default: unknown }>('../content/stories/*.json', { eager: true });

function parse<T extends z.ZodType>(schema: T, data: unknown, label: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new Error(`Invalid content in ${label}:\n${z.prettifyError(r.error)}`);
  return r.data;
}

const assets = new Map(parse(z.array(S.asset), assetsJson, 'assets.json').map((a) => [a.id, a]));
const settings = parse(S.settings, settingsJson, 'site/settings.json');
const author = parse(S.author, authorJson, 'site/author.json');
const stories = Object.entries(storyFiles).map(([file, mod]) => parse(S.story, mod.default, file));
const gallery = parse(z.array(S.galleryPair), galleryJson, 'gallery.json');
const media = parse(z.array(S.mediaEntry), mediaJson, 'media.json');
const pages = {
  home: parse(S.homePage, homeJson, 'pages/home.json'),
  'my-story': parse(S.myStoryPage, myStoryJson, 'pages/my-story.json'),
  blog: parse(S.blogPage, blogJson, 'pages/blog.json'),
  contact: parse(S.contactPage, contactJson, 'pages/contact.json'),
  coaching: parse(S.coachingPage, coachingJson, 'pages/coaching.json'),
};

// Referential integrity: every asset reference must resolve, slugs must be unique.
function collectAssetRefs(value: unknown, key = '', out: string[] = []): string[] {
  if (Array.isArray(value)) {
    if (key === 'images') value.forEach((v) => typeof v === 'string' && out.push(v));
    else value.forEach((v) => collectAssetRefs(v, '', out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string' && /^(image|mainImage|cardImage|portraitImage|heroImage|poster|video|videoPoster|overlay|india|netherlands)$/.test(k)) out.push(v);
      else collectAssetRefs(v, k, out);
    }
  }
  return out;
}
const missing = collectAssetRefs([author, stories, gallery, media, pages]).filter((id) => !assets.has(id));
if (missing.length) throw new Error(`Unknown asset ids referenced in content: ${[...new Set(missing)].join(', ')}`);
const slugs = stories.map((s) => s.slug);
const orders = stories.map((s) => s.order);
if (new Set(orders).size !== orders.length) throw new Error('Duplicate story order values');
if (new Set(slugs).size !== slugs.length) throw new Error('Duplicate story slugs');

export type PageId = keyof typeof pages;
export type Page<P extends PageId> = (typeof pages)[P];

export const getSettings = () => settings;
export const getAuthor = () => author;
export const getPage = <P extends PageId>(id: P): Page<P> => pages[id];

export function getAsset(id: string): S.Asset {
  const a = assets.get(id);
  if (!a) throw new Error(`Unknown asset: ${id}`);
  return a;
}

export function getCollectionLabel(key: S.CollectionKey): string {
  return settings.collections.find((c) => c.key === key)!.label;
}

/** Published stories only: newest first once dates exist, otherwise the stable editorial `order`. */
export function getStories(opts: { collection?: S.CollectionKey; includeDrafts?: boolean } = {}): S.Story[] {
  return stories
    .filter((s) => (opts.includeDrafts ? true : s.status === 'published'))
    .filter((s) => (opts.collection ? s.collection === opts.collection : true))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.order - b.order || a.title.localeCompare(b.title));
}

export const getStory = (slug: string) => getStories().find((s) => s.slug === slug);

export const getGallery = () => gallery.filter((g) => g.status === 'published').sort((a, b) => a.order - b.order);
export const getMedia = () =>
  media.filter((m) => m.status === 'published').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

/** Plain text used by the keyword search (published stories only). */
export function storyPlainText(s: S.Story): string {
  return s.body
    .map((b) => (b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote' ? b.text : b.type === 'list' || b.type === 'notes' ? b.items.join(' ') : ''))
    .join('\n');
}
