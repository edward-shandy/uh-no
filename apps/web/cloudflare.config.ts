import { bindings, defineConfig, exports } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'uh-no',
    compatibilityDate: '2026-12-01',
    entrypoint: 'src/worker/index.ts',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    // Per alamat internet. Longgar untuk satu kelas di WiFi yang sama, tapi menahan yang membanjiri server.
    env: {
      NEW_ROOMS: bindings.rateLimit({ namespace: '1', simple: { limit: 20, period: 60 } }),
      CONNECTIONS: bindings.rateLimit({ namespace: '2', simple: { limit: 200, period: 60 } }),
    },
    exports: {
      RoomObject: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
