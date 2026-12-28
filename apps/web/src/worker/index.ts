import { ROOM_CODE_PATTERN } from '../shared/protocol.ts';

export { RoomObject } from './room-object.ts';

declare global {
  namespace Cloudflare {
    /** Memberi tipe pada ctx.exports. */
    interface GlobalProps {
      mainModule: typeof import('./index.ts');
      durableNamespaces: 'RoomObject';
    }
  }
}

/** Tanpa I dan O supaya tidak tertukar dengan angka saat didiktekan. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_ATTEMPTS = 10;

interface Limits {
  NEW_ROOMS: RateLimit;
  CONNECTIONS: RateLimit;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname, host } = new URL(request.url);
    // Halaman situs lain tidak boleh memakai server ini. Program di luar browser tidak mengirim Origin.
    const origin = request.headers.get('Origin');
    if (origin !== null && URL.parse(origin)?.host !== host) return new Response('Asal tidak diizinkan', { status: 403 });

    if (pathname === '/api/rooms' && request.method === 'POST') {
      if (await isFlooding(env.NEW_ROOMS, request)) return new Response('Terlalu banyak room baru', { status: 429 });
      for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
        const code = randomCode();
        if (await ctx.exports.RoomObject.getByName(code).create(code)) return Response.json({ code }, { status: 201 });
      }
      return new Response('Tidak menemukan kode room kosong', { status: 503 });
    }

    const code = pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1];
    if (code && ROOM_CODE_PATTERN.test(code)) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Butuh WebSocket', { status: 426 });
      if (await isFlooding(env.CONNECTIONS, request)) return new Response('Terlalu sering menyambung', { status: 429 });
      return ctx.exports.RoomObject.getByName(code).fetch(request);
    }
    return new Response('Tidak ditemukan', { status: 404 });
  },
} satisfies ExportedHandler<Limits>;

async function isFlooding(limiter: RateLimit, request: Request): Promise<boolean> {
  const address = request.headers.get('CF-Connecting-IP');
  if (address === null) return false;
  // Satu rumah memegang jutaan alamat IPv6; yang tetap hanya empat bagian pertamanya.
  const key = address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
  return !(await limiter.limit({ key })).success;
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(bytes, (value) => CODE_LETTERS[value % CODE_LETTERS.length]).join('');
}
