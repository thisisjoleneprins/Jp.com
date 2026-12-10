#!/usr/bin/env node
// With the Vercel adapter, vercel.json headers are not applied (the build ships .vercel/output/config.json).
// Re-add year-long immutable caching for the content-hashed files in /media. No-op for local builds.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const path = '.vercel/output/config.json';
if (!existsSync(path)) process.exit(0);
const config = JSON.parse(readFileSync(path, 'utf8'));
const rule = { src: '^/media/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true };
if (!config.routes.some((r) => r.src === rule.src)) config.routes.unshift(rule);
writeFileSync(path, JSON.stringify(config, null, 2));
console.log('vercel-postbuild: /media cached for a year (immutable)');
