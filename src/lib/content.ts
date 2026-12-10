/**
 * Content access layer for everything that is not yet edited in the Studio: settings, author, assets,
 * pages, gallery and media, read from the validated JSON in src/content (also the database seed input).
 * Stories moved to the database in milestone 3A and are read through src/lib/stories.ts.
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

function parse<T extends z.ZodType>(schema: T, data: unknown, label: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new Error(`Invalid content in ${label}:\n${z.prettifyError(r.error)}`);
  return r.data;
}

const assets = new Map(parse(z.array(S.asset), assetsJson, 'assets.json').map((a) => [a.id, a]));
const settings = parse(S.settings, settingsJson, 'site/settings.json');
const author = parse(S.author, authorJson, 'site/author.json');
const gallery = parse(z.array(S.galleryPair), galleryJson, 'gallery.json');
const media = parse(z.array(S.mediaEntry), mediaJson, 'media.json');
const pages = {
  home: parse(S.homePage, homeJson, 'pages/home.json'),
  'my-story': parse(S.myStoryPage, myStoryJson, 'pages/my-story.json'),
  blog: parse(S.blogPage, blogJson, 'pages/blog.json'),
  contact: parse(S.contactPage, contactJson, 'pages/contact.json'),
  coaching: parse(S.coachingPage, coachingJson, 'pages/coaching.json'),
};

// Referential integrity: every asset reference must resolve.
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
const missing = collectAssetRefs([author, gallery, media, pages]).filter((id) => !assets.has(id));
if (missing.length) throw new Error(`Unknown asset ids referenced in content: ${[...new Set(missing)].join(', ')}`);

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

/** Image assets that may be chosen in the Studio (verified, prepared files). */
export const getImageAssets = () => [...assets.values()].filter((a) => a.kind === 'image');

export const getGallery = () => gallery.filter((g) => g.status === 'published').sort((a, b) => a.order - b.order);
export const getMedia = () =>
  media.filter((m) => m.status === 'published').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
