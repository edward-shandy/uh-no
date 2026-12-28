import type { Card } from '@uh-no/rules';
import { useState } from 'react';
import type { RoomEvent } from '../../shared/protocol.ts';

/** Sebanyak ini kartu buangan yang masih kelihatan; sisanya sudah tertimbun. */
const VISIBLE = 9;

export interface Discard {
  key: number;
  card: Card;
  /** null kalau kartunya sudah ada di meja saat layar ini dibuka. */
  playerId: string | null;
}

/** Beberapa kartu buangan terakhir. Server hanya mengirim yang teratas, jadi sisanya diingat di sini. */
export function useDiscards(top: Card, event: RoomEvent | null): Discard[] {
  const [pile, setPile] = useState<Discard[]>([{ key: 0, card: top, playerId: null }]);
  const last = pile.at(-1)!;
  if (last.card.id === top.id) return pile;
  const played = event?.kind === 'play' && event.card?.id === top.id;
  const next = { key: last.key + 1, card: top, playerId: played ? event.playerId : null };
  // Tanpa kejadian buang berarti ronde baru atau baru tersambung lagi: mulai dari tumpukan kosong.
  const changed = played ? [...pile, next].slice(-VISIBLE) : [next];
  setPile(changed);
  return changed;
}

/** Tempat jatuhnya kartu: bergantian miring ke kiri dan kanan, dan tidak pernah tepat di tengah. Jarak dalam lebar kartu. */
export function restingPlace(key: number): { degrees: number; x: number; y: number } {
  const random = (salt: number) => {
    const wave = Math.sin(key * 12.9898 + salt * 78.233) * 43758.5453;
    return wave - Math.floor(wave);
  };
  if (key === 0) return { degrees: -5, x: 0, y: 0 };
  return {
    degrees: (key % 2 ? 1 : -1) * (7 + random(1) * 24),
    x: (random(2) - 0.5) * 0.36,
    y: (random(3) - 0.5) * 0.3,
  };
}
