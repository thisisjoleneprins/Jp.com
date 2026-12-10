#!/usr/bin/env node
// Local Studio on a PRIVATE database (PGlite in .data/dev, git-ignored), seeded from src/content on every
// start (owner edits are kept). It never touches Neon, even when .env.local holds the Neon DATABASE_URL.
//   npm run studio:dev            → http://localhost:4321/studio   (owner: npm run studio:owner)
//   npm run studio:dev -- --reset → start again from the committed content
import { rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { connect } from '../db/client.mjs';
import { migrate } from '../db/migrate.mjs';
import { push } from '../db/push.mjs';

const DATABASE_URL = 'pglite:.data/dev';
if (process.argv.includes('--reset')) rmSync('.data/dev', { recursive: true, force: true });
const db = await connect(DATABASE_URL);
await migrate(db);
const { changed, skipped } = await push(db);
await db.close();
console.log(`studio:dev → private local database .data/dev (${changed} updated from src/content, ${skipped} Studio edits kept)`);
if (!process.env.STUDIO_OWNER_EMAIL) console.log('No owner yet: run `npm run studio:owner` first.');
const child = spawn('npx', ['astro', 'dev', ...process.argv.slice(2).filter((a) => a !== '--reset')], { stdio: 'inherit', env: { ...process.env, DATABASE_URL } });
child.on('exit', (code) => process.exit(code ?? 0));
