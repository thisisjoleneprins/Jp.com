#!/usr/bin/env node
// Dry run of scripts/launch/preview-check.mjs against the built app on a DISPOSABLE local database (no Vercel, no
// protection, labelled AI test adapter). Proves the checker's own logic before it is pointed at a real preview.
// Usage: npm run build && node scripts/launch/test-preview-check.mjs [--browser]
import { spawn } from 'node:child_process';
import { createHarness } from '../studio/harness.mjs';

const h = await createHarness({ extraEnv: { AI_PROVIDER: 'test' } });
let code = 1;
try {
  await h.seed();
  await h.start();
  const args = ['scripts/launch/preview-check.mjs', '--ai', ...(process.argv.includes('--browser') ? [] : ['--no-browser'])];
  code = await new Promise((resolve) => {
    const p = spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, PREVIEW_URL: h.BASE, PREVIEW_STUDIO_EMAIL: h.EMAIL, PREVIEW_STUDIO_PASSWORD: h.PASSWORD, VERCEL_AUTOMATION_BYPASS_SECRET: '' } });
    p.on('exit', resolve);
  });
} finally {
  await h.stop().catch(() => {});
  h.cleanup();
}
console.log(code === 0 ? '\npreview-check dry run: OK' : `\npreview-check dry run: FAILED (${code})`);
process.exit(code);
