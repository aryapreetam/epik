import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    emptyOutDir: true,
    outDir: 'dist',
    lib: {
      entry: resolve(import.meta.dirname, 'src/worker-entry.ts'),
      name: 'EpikWorker',
      formats: ['iife'],
      fileName: () => 'epik-worker.js',
    },
    sourcemap: false,
  },
});
