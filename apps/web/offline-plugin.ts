import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Buat `sw.js` berisi daftar semua file hasil build, supaya game bisa dibuka tanpa internet. */
export function offline(): Plugin {
  let publicDir = '';
  return {
    name: 'uh-no:offline',
    apply: 'build',
    applyToEnvironment: (environment) => environment.name === 'client',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const hash = createHash('sha256');
        // Nama file di assets/ sudah berisi hash isinya; sisanya dihitung dari isinya.
        const built = Object.values(bundle).map((file) => {
          hash.update(file.fileName).update(file.type === 'chunk' ? file.code : file.source);
          return `/${file.fileName}`;
        });
        const copied = readdirSync(publicDir).filter((name) => !name.startsWith('_') && !name.startsWith('.')).map((name) => {
          hash.update(name).update(readFileSync(join(publicDir, name)));
          return `/${name}`;
        });
        // Halamannya sendiri disimpan sebagai "/", karena server mengalihkan /index.html ke sana.
        const files = ['/', ...built.filter((path) => path !== '/index.html'), ...copied];
        const template = readFileSync(new URL('./src/client/sw.js', import.meta.url), 'utf8');
        const source = template
          .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 16)))
          .replace("['__FILES__']", JSON.stringify(files));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
