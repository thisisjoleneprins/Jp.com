#!/usr/bin/env node
// Configure the Studio owner account. Writes STUDIO_OWNER_EMAIL and STUDIO_OWNER_PASSWORD_HASH (scrypt) to
// .env.local, and an ISR_BYPASS_TOKEN if missing. The password is never printed or stored in plain text.
//   npm run studio:owner                         → asks for email and password (hidden)
//   printf '%s' "$PW" | npm run studio:owner -- --email you@example.com --password-stdin [--file .env.test]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes, scrypt } from 'node:crypto';
import { createInterface } from 'node:readline';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const file = arg('--file') ?? '.env.local';
const N = 2 ** 17, R = 8, P = 1;

function hash(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => scrypt(password.normalize('NFKC'), salt, 32, { N, r: R, p: P, maxmem: 256 * 1024 * 1024 },
    (err, key) => (err ? reject(err) : resolve(['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join(':')))));
}

async function ask(question, hidden = false) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
  const answer = await new Promise((r) => rl.question(question, r));
  rl.close(); if (hidden) process.stdout.write('\n');
  return answer;
}

async function readStdin() { let s = ''; for await (const chunk of process.stdin) s += chunk; return s.replace(/\r?\n$/, ''); }

const email = (arg('--email') ?? await ask('Owner email: ')).trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error('That is not an email address.'); process.exit(1); }
let password;
if (process.argv.includes('--password-stdin')) password = await readStdin();
else {
  password = await ask('Password (min. 12 characters, not shown): ', true);
  if (password !== await ask('Repeat password: ', true)) { console.error('The passwords do not match.'); process.exit(1); }
}
if (password.length < 12) { console.error('Use at least 12 characters.'); process.exit(1); }

const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : [];
const set = (key, value) => {
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`; else lines.push(`${key}=${value}`);
};
set('STUDIO_OWNER_EMAIL', email);
set('STUDIO_OWNER_PASSWORD_HASH', await hash(password));
if (!lines.some((l) => l.startsWith('ISR_BYPASS_TOKEN='))) set('ISR_BYPASS_TOKEN', randomBytes(32).toString('base64url'));
writeFileSync(file, lines.filter((l, i, a) => l !== '' || i < a.length - 1).join('\n') + '\n', { mode: 0o600 });
console.log(`Studio owner set to ${email} in ${file}. Existing Studio sessions are signed out.`);
