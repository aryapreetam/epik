import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const embedDist = resolve(rootDir, 'packages/embed/dist');
const playgroundDist = resolve(rootDir, 'apps/playground/dist');
const docsEpikAssets = resolve(rootDir, 'docs/assets/epik');
const siteDir = resolve(rootDir, 'site');
const sitePlaygroundDir = resolve(siteDir, 'playground');

function assertFile(path) {
  if (!existsSync(path)) {
    throw new Error(`Required build artifact missing: ${path}. Run "pnpm build" first.`);
  }
}

assertFile(resolve(embedDist, 'epik-embed.iife.js'));
assertFile(resolve(embedDist, 'epik-worker.js'));
assertFile(resolve(playgroundDist, 'index.html'));

// 1. Copy embed bundles into docs/assets/epik/ for MkDocs Material
rmSync(docsEpikAssets, { recursive: true, force: true });
mkdirSync(docsEpikAssets, { recursive: true });
for (const file of ['epik-embed.iife.js', 'epik-embed.js', 'epik-worker.js']) {
  const src = resolve(embedDist, file);
  if (existsSync(src)) {
    cpSync(src, resolve(docsEpikAssets, file));
  }
}

// 2. Build MkDocs Material site cleanly in strict mode
const mkdocsBin = process.env.MKDOCS_BIN || 'mkdocs';
execFileSync(mkdocsBin, ['build', '--strict', '--clean'], {
  cwd: rootDir,
  stdio: 'inherit',
});

// 3. Merge built Playground SPA under site/playground/
rmSync(sitePlaygroundDir, { recursive: true, force: true });
mkdirSync(sitePlaygroundDir, { recursive: true });
cpSync(playgroundDist, sitePlaygroundDir, { recursive: true });

// 4. Bypass Jekyll on GitHub Pages
writeFileSync(resolve(siteDir, '.nojekyll'), '');

const embedSizeKb = (statSync(resolve(docsEpikAssets, 'epik-embed.iife.js')).size / 1024).toFixed(1);
const workerSizeKb = (statSync(resolve(docsEpikAssets, 'epik-worker.js')).size / 1024).toFixed(1);
console.log(
  `Assembled site/ successfully:\n` +
    `  - Docs root  : site/index.html\n` +
    `  - Playground : site/playground/index.html\n` +
    `  - Embed IIFE : site/assets/epik/epik-embed.iife.js (${embedSizeKb} KB)\n` +
    `  - Worker IIFE: site/assets/epik/epik-worker.js (${workerSizeKb} KB)`
);
