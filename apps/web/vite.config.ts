import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { offline } from './offline-plugin.ts';

export default defineConfig({
  plugins: [react(), cloudflare(), offline()],
  // Three.js memang sebesar ini, dan sudah dipisah supaya baru diunduh saat meja dibuka.
  build: { chunkSizeWarningLimit: 700 },
});
