/**
 * Durable storage for uploaded image files (milestone 3B). Files are content-hashed and never overwritten.
 *  - local (default off Vercel): MEDIA_STORE_DIR or .data/media — development and tests.
 *  - vercel-blob (on Vercel): a Vercel Blob store connected to the project (BLOB_READ_WRITE_TOKEN).
 * Files are always served through /m/<asset>/<file>, which checks that the asset is published (or that the
 * owner is signed in), so draft uploads are never exposed publicly.
 */
import { getSecret } from 'astro:env/server';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

export interface MediaStore {
  name: 'local' | 'vercel-blob';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(keys: string[]): Promise<void>;
  /** Remove every file of one asset (all versions, after the asset document is deleted). */
  removeAsset(assetId: string): Promise<void>;
}

const safeKey = (key: string) => {
  if (!/^[a-z0-9-]+\/[a-z0-9.-]+$/.test(key)) throw new Error('Invalid media key');
  return key;
};

function localStore(): MediaStore {
  const root = process.env.MEDIA_STORE_DIR || '.data/media';
  const file = (key: string) => normalize(join(root, safeKey(key)));
  return {
    name: 'local',
    async put(key, body) { const f = file(key); await mkdir(dirname(f), { recursive: true }); await writeFile(f, body, { flag: 'wx' }).catch((e) => { if (e.code !== 'EEXIST') throw e; }); },
    async get(key) { try { return await readFile(file(key)); } catch { return null; } },
    async remove(keys) { await Promise.all(keys.map((k) => rm(file(k), { force: true }))); },
    async removeAsset(assetId) { if (/^[a-z0-9-]+$/.test(assetId)) await rm(normalize(join(root, assetId)), { recursive: true, force: true }); },
  };
}

function blobStore(token: string): MediaStore {
  const lib = () => import('@vercel/blob');
  return {
    name: 'vercel-blob',
    async put(key, body, contentType) {
      const { put } = await lib();
      await put(`studio/${safeKey(key)}`, body, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType, cacheControlMaxAge: 31536000, token });
    },
    async get(key) {
      const { head } = await lib();
      try {
        const meta = await head(`studio/${safeKey(key)}`, { token });
        const res = await fetch(meta.url);
        return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
      } catch { return null; }
    },
    async remove(keys) {
      const { del, head } = await lib();
      const urls = (await Promise.all(keys.map((k) => head(`studio/${safeKey(k)}`, { token }).then((m) => m.url).catch(() => null)))).filter((u): u is string => !!u);
      if (urls.length) await del(urls, { token });
    },
    async removeAsset(assetId) {
      if (!/^[a-z0-9-]+$/.test(assetId)) return;
      const { list, del } = await lib();
      let cursor: string | undefined;
      do {
        const page = await list({ prefix: `studio/${assetId}/`, cursor, token });
        if (page.blobs.length) await del(page.blobs.map((b) => b.url), { token });
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
    },
  };
}

export function mediaStore(): MediaStore {
  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  if (token) return blobStore(token);
  if (process.env.VERCEL) throw new Error('No image storage is connected. In Vercel → Storage, create a Blob store and connect it to this project (it adds BLOB_READ_WRITE_TOKEN).');
  return localStore();
}

export const contentTypeOf = (key: string) =>
  key.endsWith('.avif') ? 'image/avif' : key.endsWith('.webp') ? 'image/webp' : key.endsWith('.jpg') ? 'image/jpeg' : key.endsWith('.png') ? 'image/png' : 'application/octet-stream';
