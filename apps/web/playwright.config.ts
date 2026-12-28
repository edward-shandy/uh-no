import { defineConfig } from '@playwright/test';
import { randomAddress } from './e2e/client.ts';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../../node_modules/.cache/playwright',
  fullyParallel: true,
  timeout: 90_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Pakai Chrome yang sudah terpasang, jadi tidak perlu mengunduh browser.
    channel: 'chrome',
    // Tesnya memakai teks bahasa Indonesia. Bahasa lainnya diuji di language.spec.ts.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'uh-no:lang', value: 'id' }] }] },
    // Supaya tes yang jalan bersamaan tidak dianggap satu orang yang membanjiri server.
    extraHTTPHeaders: { 'CF-Connecting-IP': randomAddress() },
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
