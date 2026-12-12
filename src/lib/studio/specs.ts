/**
 * Studio form specs (milestone 3B): which parts of each document Jolene edits, with plain-language labels.
 * Shared by the browser form engine and the server merge. Anything not listed here (ids, provenance, the hero
 * video files, brand/site URL, collection keys) is never shown and is preserved on save.
 */
export type Field =
  | { type: 'text' | 'textarea' | 'url' | 'email'; key: string; label: string; help?: string; rows?: number; max?: number; optional?: boolean; ai?: boolean }
  | { type: 'number'; key: string; label: string; help?: string; min: number; max: number }
  | { type: 'boolean'; key: string; label: string; help?: string }
  | { type: 'date'; key: string; label: string; help?: string; optional?: boolean }
  | { type: 'select'; key: string; label: string; help?: string; options: { value: string; label: string }[] }
  | { type: 'image'; key: string; label: string; help?: string; optional?: boolean; matchShapeOf?: string }
  | { type: 'link'; key: string; label: string; help?: string }
  | { type: 'group'; key: string; label: string; help?: string; fields: Field[]; optional?: boolean }
  | { type: 'list'; key: string; label: string; help?: string; item: Field; itemLabel: string; titleKey?: string; min?: number; max?: number; fixed?: boolean; idFrom?: string }
  | { type: 'blocks'; key: string; label: string; help?: string };

export interface DocSpec { kind: 'page' | 'settings' | 'author' | 'gallery_pair' | 'media_entry'; id?: string; title: string; path: string; intro?: string; fields: Field[] }

const meta: Field[] = [
  { type: 'text', key: 'title', label: 'Page title (browser tab and search results)', max: 360 },
  { type: 'textarea', key: 'metaDescription', label: 'Search description', help: 'Shown by Google and when the page is shared. About 150 characters.', rows: 3, max: 1200, ai: true },
];
const paragraphs = (key: string, label: string, help?: string): Field =>
  ({ type: 'list', key, label, help, itemLabel: 'Paragraph', item: { type: 'textarea', key: '', label: 'Paragraph', rows: 4, ai: true } });

export const PAGE_SPECS: Record<string, DocSpec> = {
  home: {
    kind: 'page', id: 'home', title: 'Home', path: '/', fields: [
      { type: 'group', key: 'hero', label: 'Opening section', fields: [
        { type: 'text', key: 'headline', label: 'Headline', max: 360, ai: true },
        { type: 'textarea', key: 'intro', label: 'Introduction', rows: 4, max: 2400, ai: true },
        { type: 'group', key: 'readMore', label: '“Read more” text', fields: [
          { type: 'text', key: 'label', label: 'Button text to open', max: 200 },
          { type: 'text', key: 'lessLabel', label: 'Button text to close', max: 200 },
          paragraphs('paragraphs', 'Paragraphs shown after “Read more”'),
        ] },
        { type: 'link', key: 'cta', label: 'Button' },
        { type: 'image', key: 'poster', label: 'Background image', help: 'Shown full width behind the headline. Set the focus point in the media library so the subject stays visible on phones.' },
        { type: 'boolean', key: 'motion', label: 'Play the windmill animation', help: 'The animation was made for the original gateway image. Turn it off if you choose a different background image.' },
      ] },
      { type: 'group', key: 'transition', label: 'Line above the stories', fields: [{ type: 'text', key: 'text', label: 'Text', max: 480, ai: true }] },
      { type: 'group', key: 'storiesPreview', label: 'Stories slider', fields: [{ type: 'number', key: 'limit', label: 'Number of latest stories shown', min: 1, max: 8 }] },
      { type: 'group', key: 'quote', label: 'Quote', fields: [
        { type: 'textarea', key: 'text', label: 'Quote', rows: 3, max: 1200, ai: true },
        { type: 'image', key: 'image', label: 'Background image' },
      ] },
      { type: 'group', key: 'gallery', label: 'Gallery', help: 'The photo pairs themselves are edited under Gallery.', fields: [{ type: 'text', key: 'title', label: 'Heading', max: 480, ai: true }] },
      ...meta,
    ],
  },
  'my-story': {
    kind: 'page', id: 'my-story', title: 'My Story', path: '/my-story', fields: [
      { type: 'image', key: 'image', label: 'Photo' },
      paragraphs('paragraphs', 'Text'),
      { type: 'list', key: 'ctas', label: 'Buttons', itemLabel: 'Button', max: 4, item: { type: 'link', key: '', label: 'Button' } },
      ...meta,
    ],
  },
  blog: {
    kind: 'page', id: 'blog', title: 'Blog page', path: '/blog', intro: 'The page that lists all stories. The stories themselves are edited under Stories.', fields: [
      { type: 'text', key: 'headline', label: 'Headline', max: 360, ai: true },
      { type: 'image', key: 'heroImage', label: 'Header image' },
      paragraphs('intro', 'Introduction'),
      { type: 'text', key: 'searchLabel', label: 'Search box label', max: 240 },
      ...meta,
    ],
  },
  coaching: {
    kind: 'page', id: 'coaching', title: 'Coaching', path: '/coaching', fields: [
      { type: 'text', key: 'headline', label: 'Headline', max: 360, ai: true },
      { type: 'image', key: 'heroImage', label: 'Header image' },
      paragraphs('intro', 'Introduction'),
      { type: 'text', key: 'servicesHeading', label: 'Services heading', max: 360, ai: true },
      { type: 'text', key: 'servicesSubheading', label: 'Services subheading', max: 600, ai: true },
      { type: 'list', key: 'tiles', label: 'Service tiles', fixed: true, itemLabel: 'Tile', titleKey: 'title', item: { type: 'group', key: '', label: 'Tile', fields: [
        { type: 'text', key: 'title', label: 'Title', max: 240, ai: true },
        { type: 'image', key: 'image', label: 'Image' },
        paragraphs('intro', 'Short text (always visible)'),
        { type: 'blocks', key: 'more', label: 'Expanded text (shown after “Read more”)' },
        { type: 'link', key: 'cta', label: 'Button' },
      ] } },
      { type: 'group', key: 'closing', label: 'Closing', fields: [
        { type: 'textarea', key: 'text', label: 'Text', rows: 3, max: 1800, ai: true },
        { type: 'link', key: 'cta', label: 'Button' },
      ] },
      ...meta,
    ],
  },
  contact: {
    kind: 'page', id: 'contact', title: 'Contact', path: '/contact', fields: [
      paragraphs('intro', 'Introduction'),
      { type: 'list', key: 'options', label: 'Contact options', itemLabel: 'Option', titleKey: 'title', idFrom: 'title', min: 1, max: 6, item: { type: 'group', key: '', label: 'Option', fields: [
        { type: 'text', key: 'title', label: 'Title', max: 240, ai: true },
        { type: 'textarea', key: 'text', label: 'Text', rows: 3, max: 1800, ai: true },
        { type: 'email', key: 'email', label: 'Email address' },
      ] } },
      ...meta,
    ],
  },
};

export const SITE_SPECS: Record<string, DocSpec> = {
  settings: {
    kind: 'settings', id: 'settings', title: 'Navigation & footer', path: '/', intro: 'Changes here appear on every page.', fields: [
      { type: 'list', key: 'nav', label: 'Menu', itemLabel: 'Menu item', titleKey: 'label', min: 1, max: 8, help: 'Order, labels and destinations of the main menu (also used in the footer).', item: { type: 'link', key: '', label: 'Menu item' } },
      { type: 'group', key: 'footer', label: 'Footer', fields: [
        { type: 'text', key: 'headline', label: 'Footer headline', max: 240, ai: true },
        { type: 'text', key: 'newsletterHeading', label: 'Newsletter line', help: 'Heading above the newsletter sign-up. Shown even while the sign-up form is off.', max: 480, ai: true },
        { type: 'boolean', key: 'newsletterEnabled', label: 'Show the newsletter sign-up form', help: 'Takes effect when you publish, and only on a site whose newsletter sending is set up (see the status above). Readers confirm by email before anything is sent to them.' },
        { type: 'text', key: 'newsletterPrivacyHref', label: 'Privacy notice link (optional)', help: 'Shown under the sign-up form. A page on this site such as /privacy, or a full https:// address.', max: 500, optional: true },
        { type: 'text', key: 'copyrightName', label: 'Copyright name', max: 240 },
      ] },
      { type: 'list', key: 'collections', label: 'Story collections', fixed: true, itemLabel: 'Collection', titleKey: 'label', help: 'Names of the two story collections.', item: { type: 'group', key: '', label: 'Collection', fields: [{ type: 'text', key: 'label', label: 'Name', max: 200 }] } },
    ],
  },
  author: {
    kind: 'author', id: 'jolene-prins', title: 'About the author', path: '/blog', intro: 'The short bio at the end of every story.', fields: [
      { type: 'text', key: 'name', label: 'Name', max: 240 },
      { type: 'text', key: 'label', label: 'Small heading', max: 240 },
      paragraphs('bio', 'Bio'),
      { type: 'image', key: 'image', label: 'Portrait', optional: true },
    ],
  },
};

export const GALLERY_ITEM: Field[] = [
  { type: 'text', key: 'subject', label: 'Subject', help: 'For example “Gate”. Used for the alternative text when the pair switches.', max: 200 },
  { type: 'image', key: 'india', label: 'India photo', matchShapeOf: 'netherlands' },
  { type: 'image', key: 'netherlands', label: 'Netherlands photo', help: 'Shown when the visitor hovers or taps. Both photos need the same shape.', matchShapeOf: 'india' },
];

export const MEDIA_ITEM: Field[] = [
  { type: 'select', key: 'kind', label: 'Type', options: [
    { value: 'article', label: 'Article' }, { value: 'interview', label: 'Interview' }, { value: 'issue', label: 'Magazine issue' }, { value: 'list', label: 'List feature' }] },
  { type: 'text', key: 'outlet', label: 'Publication', max: 360 },
  { type: 'text', key: 'title', label: 'Title', max: 720 },
  { type: 'text', key: 'listing', label: 'How Jolene appears in a list feature', optional: true, max: 720 },
  { type: 'date', key: 'date', label: 'Date', optional: true },
  { type: 'url', key: 'url', label: 'Link to the article' },
  { type: 'image', key: 'image', label: 'Image', optional: true },
  { type: 'boolean', key: 'imageIsIssueCover', label: 'The image is the magazine cover' },
  { type: 'group', key: 'issue', label: 'Magazine issue (optional)', optional: true, fields: [
    { type: 'text', key: 'title', label: 'Issue title', max: 480 },
    { type: 'text', key: 'edition', label: 'Edition', optional: true, max: 240 },
    { type: 'url', key: 'url', label: 'Link to the issue' },
  ] },
];

export const PAGE_PATHS: Record<string, string> = { home: '/', 'my-story': '/my-story', blog: '/blog', coaching: '/coaching', contact: '/contact' };
