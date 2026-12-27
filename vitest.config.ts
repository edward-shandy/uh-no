import { defineConfig } from 'vitest/config';

// Tes di apps/web/e2e dijalankan Playwright.
export default defineConfig({ test: { include: ['**/test/*.test.ts'] } });
