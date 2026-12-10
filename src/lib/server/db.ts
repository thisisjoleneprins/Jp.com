/**
 * Server-only database access for the running site (public pages + Studio).
 * Neon (serverless HTTP driver) in production; PGlite (in-process Postgres) when DATABASE_URL starts with
 * `pglite:`, for local development and tests. No fallback: without a database the request fails loudly.
 */
import { getSecret } from 'astro:env/server';

export interface Db {
  kind: 'neon' | 'pglite';
  query<T = Record<string, any>>(text: string, params?: unknown[]): Promise<T[]>;
}

let current: Promise<Db> | undefined;

export function db(): Promise<Db> {
  current ??= open().catch((err) => { current = undefined; throw err; });
  return current;
}

async function open(): Promise<Db> {
  const url = getSecret('DATABASE_URL');
  if (!url) throw new Error('DATABASE_URL is not configured: the site cannot read its published content.');
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const pg = new PGlite(url === 'pglite:memory' ? undefined : url.slice('pglite:'.length));
    return { kind: 'pglite', query: async (text, params = []) => (await pg.query(text, params)).rows as any[] };
  }
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return { kind: 'neon', query: (text, params = []) => sql.query(text, params) as Promise<any[]> };
}
