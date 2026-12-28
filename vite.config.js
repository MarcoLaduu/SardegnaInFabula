import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// La build finisce in docs/, così GitHub Pages la pubblica dal ramo main.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
