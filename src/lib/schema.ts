import { z } from 'astro/zod';

/** Shared, CMS-ready content schemas. The Studio backend (milestone 3A) must emit the same shapes. */

export const assetId = z.string().regex(/^[a-z0-9-]+$/);
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const status = z.enum(['draft', 'published']);
export const link = z.object({ label: z.string().min(1), href: z.string().min(1) });

/** [width, url] pairs per format, smallest first. URLs are root-relative (/media/…); PUBLIC_MEDIA_BASE_URL may prefix them. */
const mediaPath = z.string().regex(/^\/(media|m)\//, 'must be a /media/ or /m/ path');
const variantList = z.array(z.tuple([z.number().int().positive(), mediaPath])).min(1);

export const asset = z.object({
  id: assetId,
  kind: z.enum(['image', 'video', 'overlay']),
  src: mediaPath,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Dominant colour, painted while the image loads. */
  color: z.string().regex(/^#[0-9a-f]{6}$/).optional(),
  sources: z.object({ avif: variantList.optional(), webp: variantList.optional(), jpg: variantList.optional(), mp4: variantList.optional() }),
  poster: mediaPath.optional(),
  alt: z.string().min(1),
  credit: z.string().optional(),
  /** Focal point in percent; used as object-position so crops (e.g. on phones) keep the subject. */
  focus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(),
  /** Upload provenance (Studio media library); never shown in everyday forms. */
  upload: z.object({ filename: z.string(), uploadedAt: z.string(), bytes: z.number().int().nonnegative() }).optional(),
});

export const collectionKey = z.enum(['beyond-two-worlds', 'beyond-the-work']);

export const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: z.string().min(1) }),
  z.object({ type: z.literal('heading'), text: z.string().min(1) }),
  z.object({ type: z.literal('list'), items: z.array(z.string().min(1)).min(1) }),
  z.object({ type: z.literal('quote'), text: z.string().min(1) }),
  z.object({ type: z.literal('notes'), items: z.array(z.string().min(1)).min(1) }),
  z.object({ type: z.literal('figure'), layout: z.enum(['single', 'pair']), images: z.array(assetId).min(1).max(2) }),
]);

export const story = z.object({
  id: slug,
  slug,
  status,
  /** Stable editorial order for undated stories (lower first). */
  order: z.number().int().nonnegative(),
  collection: collectionKey,
  title: z.string().min(1),
  subtitle: z.string().optional(),
  excerpt: z.string().min(1),
  author: slug,
  publishedAt: z.iso.date().optional(),
  mainImage: assetId,
  cardImage: assetId.optional(),
  portraitImage: assetId.optional(),
  body: z.array(block).min(1),
  source: z.object({ path: z.string(), language: z.literal('en'), sourceTitle: z.string().optional() }),
});

export const settings = z.object({
  brand: z.object({ name: z.string(), monogram: z.string(), homeHref: z.string() }),
  siteUrl: z.url(),
  nav: z.array(link).min(1),
  footer: z.object({
    headline: z.string(),
    newsletterHeading: z.string(),
    newsletterEnabled: z.boolean(),
    /** Optional link to the privacy notice under the sign-up form (a site path or an https URL). */
    newsletterPrivacyHref: z.string().max(500).regex(/^(\/(?!\/)|https:\/\/)[^\s"'<>]*$/).optional(),
    copyrightName: z.string(),
  }),
  collections: z.array(z.object({ key: collectionKey, label: z.string() })).length(2),
});

export const author = z.object({ id: slug, name: z.string(), label: z.string(), bio: z.array(z.string()).min(1), image: assetId.optional() });

export const galleryPair = z.object({
  id: slug, subject: z.string(), order: z.number().int(), status, india: assetId, netherlands: assetId,
});

export const mediaEntry = z.object({
  id: slug,
  status,
  kind: z.enum(['article', 'interview', 'issue', 'list']),
  outlet: z.string(),
  title: z.string(),
  /** How Jolene appears inside a list feature (e.g. her numbered entry). */
  listing: z.string().optional(),
  date: z.iso.date().optional(),
  url: z.url(),
  image: assetId.optional(),
  imageIsIssueCover: z.boolean().default(false),
  issue: z.object({ title: z.string(), edition: z.string().optional(), url: z.url() }).optional(),
});

const page = { title: z.string(), metaDescription: z.string() };

export const homePage = z.object({
  id: z.literal('home'), ...page,
  hero: z.object({
    headline: z.string(), intro: z.string(),
    readMore: z.object({ label: z.string(), lessLabel: z.string(), paragraphs: z.array(z.string()) }),
    cta: link, poster: assetId, video: assetId.optional(), videoPoster: assetId.optional(), overlay: assetId.optional(),
    /** Windmill animation over the hero image (made for the original gateway image). Default on. */
    motion: z.boolean().optional(),
  }),
  transition: z.object({ text: z.string() }),
  storiesPreview: z.object({ limit: z.number().int().positive() }),
  quote: z.object({ text: z.string(), image: assetId }),
  gallery: z.object({ title: z.string() }),
});

export const myStoryPage = z.object({
  id: z.literal('my-story'), ...page, image: assetId, paragraphs: z.array(z.string()).min(1), ctas: z.array(link),
});

export const blogPage = z.object({
  id: z.literal('blog'), ...page, headline: z.string(), intro: z.array(z.string()), heroImage: assetId, searchLabel: z.string(),
});

export const contactPage = z.object({
  id: z.literal('contact'), ...page, intro: z.array(z.string()),
  options: z.array(z.object({ id: slug, title: z.string(), text: z.string(), email: z.email() })),
});

export const serviceTile = z.object({
  id: slug, title: z.string(), image: assetId, intro: z.array(z.string()).min(1), more: z.array(block), cta: link,
});

export const coachingPage = z.object({
  id: z.literal('coaching'), ...page, headline: z.string(), heroImage: assetId, intro: z.array(z.string()),
  servicesHeading: z.string(), servicesSubheading: z.string(), tiles: z.array(serviceTile).length(3),
  closing: z.object({ text: z.string(), cta: link }),
});

export type Asset = z.infer<typeof asset>;
export type Block = z.infer<typeof block>;
export type Story = z.infer<typeof story>;
export type CollectionKey = z.infer<typeof collectionKey>;
export type GalleryPair = z.infer<typeof galleryPair>;
export type MediaEntry = z.infer<typeof mediaEntry>;
