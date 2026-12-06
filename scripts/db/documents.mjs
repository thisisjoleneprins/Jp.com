// Mapping between the committed content files (src/content) and content_documents rows.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
import { isDeepStrictEqual } from 'node:util';

// Postgres jsonb does not keep key order. Follow the key order of the file already on disk (then of `shape`),
// and leave files whose content is unchanged untouched, so a pull never produces noise in Git.
function ordered(v, shape) {
  if (Array.isArray(v)) return v.map((x, i) => ordered(x, Array.isArray(shape) ? (shape.find((s) => s?.id !== undefined && s.id === x?.id) ?? shape[i]) : undefined));
  if (!v || typeof v !== 'object') return v;
  const ref = shape && typeof shape === 'object' && !Array.isArray(shape) ? Object.keys(shape) : [];
  const keys = [...ref.filter((k) => k in v), ...Object.keys(v).filter((k) => !ref.includes(k))];
  return Object.fromEntries(keys.map((k) => [k, ordered(v[k], shape?.[k])]));
}
const write = (p, v) => {
  const old = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : undefined;
  if (old !== undefined && isDeepStrictEqual(old, v)) return;
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, JSON.stringify(ordered(v, old), null, 2) + '\n');
};

/** Every document in the content folder, with whether it is currently published. */
export function readContent(dir = 'src/content') {
  const docs = [];
  for (const f of readdirSync(join(dir, 'stories')).filter((f) => f.endsWith('.json')).sort()) {
    const s = read(join(dir, 'stories', f));
    docs.push({ kind: 'story', id: s.id, data: s, published: s.status === 'published', sort_order: s.order });
  }
  for (const f of readdirSync(join(dir, 'pages')).filter((f) => f.endsWith('.json')).sort()) {
    const p = read(join(dir, 'pages', f)); docs.push({ kind: 'page', id: p.id, data: p, published: true, sort_order: null });
  }
  docs.push({ kind: 'settings', id: 'settings', data: read(join(dir, 'site/settings.json')), published: true, sort_order: null });
  const a = read(join(dir, 'site/author.json')); docs.push({ kind: 'author', id: a.id, data: a, published: true, sort_order: null });
  read(join(dir, 'gallery.json')).forEach((g) => docs.push({ kind: 'gallery_pair', id: g.id, data: g, published: g.status === 'published', sort_order: g.order }));
  read(join(dir, 'media.json')).forEach((m, i) => docs.push({ kind: 'media_entry', id: m.id, data: m, published: m.status === 'published', sort_order: i }));
  read(join(dir, 'assets/assets.json')).forEach((x, i) => docs.push({ kind: 'asset', id: x.id, data: x, published: true, sort_order: i }));
  return docs;
}

/** Write the published snapshot in exactly the layout the site reads. */
export function writeSnapshot(rows, dir = 'src/content') {
  const by = (k) => rows.filter((r) => r.kind === k).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id.localeCompare(b.id));
  // a story unpublished in the Studio must disappear from the build, so drop story files not in the snapshot
  const storyDir = join(dir, 'stories'); const keep = new Set(by('story').map((r) => `${r.id}.json`));
  if (existsSync(storyDir)) for (const f of readdirSync(storyDir)) if (f.endsWith('.json') && !keep.has(f)) rmSync(join(storyDir, f));
  for (const r of by('story')) write(join(dir, 'stories', `${r.id}.json`), { ...r.published, status: 'published' });
  for (const r of by('page')) write(join(dir, 'pages', `${r.id}.json`), r.published);
  const settings = by('settings')[0]; if (settings) write(join(dir, 'site/settings.json'), settings.published);
  const author = by('author')[0]; if (author) write(join(dir, 'site/author.json'), author.published);
  write(join(dir, 'gallery.json'), by('gallery_pair').map((r) => r.published));
  write(join(dir, 'media.json'), by('media_entry').map((r) => r.published));
  write(join(dir, 'assets/assets.json'), by('asset').map((r) => r.published));
  return { stories: by('story').length };
}
