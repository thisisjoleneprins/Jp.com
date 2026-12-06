/// <reference types="astro/client" />
interface ImportMetaEnv {
  /** Optional origin for hashed media files (Vercel Blob / CDN). Empty = served from this site's /media. */
  readonly PUBLIC_MEDIA_BASE_URL?: string;
  /** Neon Postgres connection string — build-time content pull and the Studio (server only). */
  readonly DATABASE_URL?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
