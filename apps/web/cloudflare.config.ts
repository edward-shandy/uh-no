import { defineConfig, exports } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'uh-no',
    compatibilityDate: '2026-12-01',
    entrypoint: 'src/worker/index.ts',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    exports: {
      RoomObject: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
