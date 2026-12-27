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

export default {
  async fetch(request, _env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/rooms' && request.method === 'POST') {
      for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
        const code = randomCode();
        if (await ctx.exports.RoomObject.getByName(code).create(code)) return Response.json({ code }, { status: 201 });
      }
      return new Response('Tidak menemukan kode room kosong', { status: 503 });
    }

    const code = pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1];
    if (code && ROOM_CODE_PATTERN.test(code)) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Butuh WebSocket', { status: 426 });
      return ctx.exports.RoomObject.getByName(code).fetch(request);
    }
    return new Response('Tidak ditemukan', { status: 404 });
  },
} satisfies ExportedHandler;

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(bytes, (value) => CODE_LETTERS[value % CODE_LETTERS.length]).join('');
}
