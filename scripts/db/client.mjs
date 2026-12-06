// Minimal database client: Neon (serverless HTTP) in production, PGlite (in-process Postgres) for tests.
//   DATABASE_URL=postgres://…neon.tech/…   → Neon
//   DATABASE_URL=pglite:memory | pglite:./path → PGlite (no account needed)
export function splitSql(text) {
  return text.split(/;\s*(?:\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
}

export async function connect(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is not set');
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite(url === 'pglite:memory' ? undefined : url.slice('pglite:'.length));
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
