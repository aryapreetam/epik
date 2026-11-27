import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, 'src/index.ts'),
        analyzer: resolve(import.meta.dirname, 'src/analyzer.ts'),
        runner: resolve(import.meta.dirname, 'src/runner.ts'),
        'epik-compiler.worker': resolve(import.meta.dirname, 'src/epik-compiler.worker.ts'),
      },
      formats: ['es'],
    },
    sourcemap: true,
    rollupOptions: {
      external: ['kotlin', 'kotlinx-coroutines-core'],
    },
  },
});
