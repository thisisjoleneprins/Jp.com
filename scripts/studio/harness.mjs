// Shared test harness: disposable PGlite database + media folder, the built Node server, a cookie-jar HTTP client.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { randomBytes, scrypt } from 'node:crypto';
import { connect } from '../db/client.mjs';
import { migrate } from '../db/migrate.mjs';
import { push } from '../db/push.mjs';

export async function createHarness({ extraEnv = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'jp-studio-'));
  const DATABASE_URL = `pglite:${join(dir, 'db')}`;
  const PORT = 4810 + Math.floor(Math.random() * 400), BASE = `http://127.0.0.1:${PORT}`;
  const EMAIL = 'owner@studio.test', PASSWORD = randomBytes(18).toString('base64url');
  const hash = await new Promise((res, rej) => { const salt = randomBytes(16); scrypt(PASSWORD, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
    (e, k) => (e ? rej(e) : res(['scrypt', 2 ** 17, 8, 1, salt.toString('base64url'), k.toString('base64url')].join(':')))); });
  const env = { ...process.env, DATABASE_URL, MEDIA_STORE_DIR: join(dir, 'media'), HOST: '127.0.0.1', PORT: String(PORT), STUDIO_OWNER_EMAIL: EMAIL, STUDIO_OWNER_PASSWORD_HASH: hash, ...extraEnv };
  delete env.VERCEL; delete env.VERCEL_ENV; delete env.BLOB_READ_WRITE_TOKEN; delete env.ANTHROPIC_API_KEY; delete env.BOOKING_ENABLED; delete env.BOOKING_EVENT_URL;
  for (const k of Object.keys(env)) if (/^(NEWSLETTER_|RESEND_)/.test(k) && !(k in extraEnv)) delete env[k];
  let server;
  const h = {
    dir, BASE, EMAIL, PASSWORD, env, log: '',
    async withDb(fn) { const db = await connect(DATABASE_URL); try { return await fn(db); } finally { await db.close(); } },
    async seed() { return h.withDb(async (db) => { await migrate(db); return push(db); }); },
    async start(overrides = {}) {
      const runEnv = { ...env, ...overrides };
      for (const [k, v] of Object.entries(overrides)) if (v === undefined) delete runEnv[k];
      server = spawn(process.execPath, ['dist/server/entry.mjs'], { env: runEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      server.stderr.on('data', (d) => { const s = String(d); h.log += s; if (!/ExperimentalWarning/.test(s)) process.stderr.write(`[server] ${s}`); });
      server.stdout.on('data', (d) => { h.log += String(d); });
      for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/studio/login`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 150)); }
      throw new Error('server did not start');
    },
    async stop() { if (!server) return; const exited = new Promise((r) => server.once('exit', r)); server.kill('SIGTERM'); await exited; server = undefined; },
    cleanup(keep = false) { if (!keep) rmSync(dir, { recursive: true, force: true }); else console.log('kept', dir); },
    client(name) {
      let cookie = '';
      return {
        name, get cookie() { return cookie; }, set cookie(v) { cookie = v; },
        async req(path, { method = 'GET', json, form, multipart, origin = true, headers = {} } = {}) {
          const hd = { ...headers }; if (cookie) hd.cookie = cookie;
          if (method !== 'GET' && origin) hd.origin = BASE;
          let body;
          if (json !== undefined) { hd['content-type'] = 'application/json'; body = JSON.stringify(json); }
          if (form) { hd['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
          if (multipart) body = multipart;
          const res = await fetch(BASE + path, { method, headers: hd, body, redirect: 'manual' });
          for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); if (pair.startsWith('jp_studio=')) cookie = /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) ? '' : pair; }
          const buf = Buffer.from(await res.arrayBuffer());
          const text = buf.toString('utf8');
          let data; try { data = JSON.parse(text); } catch {}
          return { status: res.status, location: res.headers.get('location'), headers: res.headers, text, json: data, bytes: buf.length };
        },
        signIn(password = PASSWORD) { return this.req('/api/studio/session', { method: 'POST', form: { email: EMAIL, password, next: '/studio' } }); },
      };
    },
  };
  return h;
}

export function reporter() {
  const results = []; let section = '';
  return {
    step(s) { section = s; console.log(`\n== ${s}`); },
    ok(name, cond, detail = '') { results.push([cond ? 'PASS' : 'FAIL', `${section} · ${name}`, detail]); if (!cond) console.log('FAIL', section, name, detail); },
    finish() {
      console.log(''); results.forEach((r) => console.log(r.join(' | ')));
      const failed = results.filter((r) => r[0] === 'FAIL').length;
      console.log(`${results.length - failed} pass / ${results.length}`);
      return failed;
    },
  };
}
