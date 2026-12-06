// Content checks that run without the iCloud folder: every media variant referenced by the manifest exists.
import { readFileSync, existsSync } from 'node:fs';
const assets = JSON.parse(readFileSync('src/content/assets/assets.json', 'utf8'));
let bad = 0, files = 0;
for (const a of assets) {
  const urls = [a.src, a.poster, ...Object.values(a.sources ?? {}).flat().map((v) => v[1])].filter(Boolean);
  for (const u of urls) { files++; if (!existsSync('public' + u)) { console.error('missing', u); bad++; } }
  if (!a.alt?.trim()) { console.error('missing alt', a.id); bad++; }
  if (a.kind === 'image' && !(a.sources?.webp && a.sources?.jpg)) { console.error('missing formats', a.id); bad++; }
}
console.log(`${assets.length} assets, ${files} files checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
