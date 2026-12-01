import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` → dist/ for Netlify. `npm run build:single` → one self-contained
// index.html (used for claude.ai artifact previews).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    // three.js changes rarely, game code every PR: separate chunks mean returning players
    // re-download only the game code after a deploy. (Single-file builds inline everything.)
    rollupOptions: mode === 'single' ? undefined : { output: { manualChunks: { three: ['three'] } } },
  },
}));
