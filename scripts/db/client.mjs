// Minimal database client: Neon (serverless HTTP) in production, PGlite (in-process Postgres) for tests.
//   DATABASE_URL=postgres://…neon.tech/…   → Neon
//   DATABASE_URL=pglite:memory | pglite:./path → PGlite (no account needed)
export function splitSql(text) {
  return text.split(/;\s*(?:\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
}

/** The connection string: DATABASE_URL, else whichever Postgres URL `neon deploy` wrote (pooled host preferred). */
export function databaseUrl(env = process.env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const urls = Object.entries(env).filter(([, v]) => /^postgres(ql)?:\/\//.test(v ?? ''));
  const pooled = urls.find(([k, v]) => !/UNPOOLED|DIRECT/i.test(k) && /-pooler\./.test(v));
  return (pooled ?? urls.find(([k]) => !/UNPOOLED|DIRECT/i.test(k)) ?? urls[0])?.[1];
}

export async function connect(url = databaseUrl()) {
  if (!url) throw new Error('No database URL: set DATABASE_URL (or run `neon deploy`, which writes it to .env / .env.local)');
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const path = url === 'pglite:memory' ? undefined : url.slice('pglite:'.length);
    if (path) (await import('node:fs')).mkdirSync((await import('node:path')).dirname(path), { recursive: true });
    const db = new PGlite(path);
    return {
      kind: 'pglite',
      query: async (text, params = []) => (await db.query(text, params)).rows,
      exec: async (text) => { await db.exec(text); },
      close: () => db.close(),
    };
  }
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return {
    kind: 'neon',
    query: (text, params = []) => sql.query(text, params),
    exec: async (text) => { for (const st of splitSql(text)) await sql.query(st); },
    close: async () => {},
  };
}
