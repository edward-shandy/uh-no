import type { IceServer } from '../shared/protocol.ts';

/** Kunci TURN Cloudflare, boleh tidak ada. Tanpa itu, suara hanya tersambung kalau kedua jaringan mengizinkan sambungan langsung. */
export interface TurnKey {
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

/** Memberi tahu browser alamatnya sendiri; cukup untuk sambungan langsung di kebanyakan WiFi rumah. */
const STUN: IceServer = { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] };
const TTL_SECONDS = 24 * 60 * 60;
/** Ambil yang baru jauh sebelum kedaluwarsa. */
const REUSE_MS = 6 * 60 * 60 * 1000;

let cached: { servers: IceServer[]; at: number } | null = null;

export async function iceServers({ TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token }: TurnKey): Promise<IceServer[]> {
  if (!id || !token) return [STUN];
  if (cached && Date.now() - cached.at < REUSE_MS) return cached.servers;
  try {
    const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_SECONDS }),
    });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const { iceServers: relays } = (await response.json()) as { iceServers: IceServer[] };
    // Browser memblokir port 53, dan menunggunya hanya memperlambat sambungan.
    const usable = relays.map((server) => ({ ...server, urls: [server.urls].flat().filter((url) => !/:53(\?|$)/.test(url)) }));
    cached = { servers: [STUN, ...usable], at: Date.now() };
    return cached.servers;
  } catch (error) {
    console.error('Gagal mengambil server TURN:', error);
    return [STUN];
  }
}
