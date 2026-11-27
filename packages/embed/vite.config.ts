import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    emptyOutDir: false,
    outDir: 'dist',
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'EpikEmbed',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'iife' ? 'epik-embed.iife.js' : 'epik-embed.js'),
    },
    sourcemap: true,
  },
});
