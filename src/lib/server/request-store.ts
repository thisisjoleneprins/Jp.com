/**
 * Per-request state (set by src/middleware.ts): a memo so each request reads each kind of content once, and an
 * optional preview overlay that the Studio uses to render real pages with draft data. Never shared between requests.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export interface PreviewOverlay {
  /** "kind:id" → draft data to use instead of the published revision (documents may be unpublished). */
  docs: Map<string, unknown>;
  /** Kinds whose every document should be read from drafts (e.g. the whole gallery). */
  kinds: Set<string>;
  /** Resolve assets from their drafts (owner preview of new or changed images). */
  draftAssets: boolean;
  /** Text and back-link for the preview bar drawn by BaseLayout. */
  bar?: { label: string; back: string };
}

interface Store { memo: Map<string, Promise<unknown>>; preview?: PreviewOverlay }
const als = new AsyncLocalStorage<Store>();

export const runWithRequestStore = <T>(fn: () => T): T => als.run({ memo: new Map() }, fn);

export function memo<T>(key: string, load: () => Promise<T>): Promise<T> {
  const store = als.getStore();
  if (!store) return load();
  let p = store.memo.get(key) as Promise<T> | undefined;
  if (!p) { p = load(); store.memo.set(key, p); p.catch(() => store.memo.delete(key)); }
  return p;
}

/** Studio preview routes call this (after the owner check) before rendering a view. */
export function setPreview(overlay: PreviewOverlay): void {
  const store = als.getStore();
  if (!store) throw new Error('Preview needs the request store (src/middleware.ts).');
  store.preview = overlay;
  store.memo.clear();
}

export const getPreview = (): PreviewOverlay | undefined => als.getStore()?.preview;
