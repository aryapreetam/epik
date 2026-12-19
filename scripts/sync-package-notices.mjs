import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] ?? 'copy';
const pkgDir = process.cwd();
const files = ['LICENSE', 'THIRD_PARTY_NOTICES.md'];

for (const file of files) {
  const dest = resolve(pkgDir, file);
  if (mode === 'clean') {
    rmSync(dest, { force: true });
  } else {
    const src = resolve(rootDir, file);
    if (!existsSync(src)) throw new Error(`Missing required license file: ${src}`);
    cpSync(src, dest);
  }
}
