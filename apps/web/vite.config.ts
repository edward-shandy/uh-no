import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), cloudflare()],
  // Three.js memang sebesar ini, dan sudah dipisah supaya baru diunduh saat meja dibuka.
  build: { chunkSizeWarningLimit: 700 },
});
