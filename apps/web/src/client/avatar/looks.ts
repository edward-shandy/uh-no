import type { PlayerView } from '../../shared/protocol.ts';
import data from './looks.json';

/** Rupa pemain. looks.json juga dibaca art/dolls.py, jadi boneka di meja 3D dan gambarnya di halaman lain selalu sama. */

type Triple = [number, number, number];

export interface Part {
  shape: 'ball' | 'tube' | 'ring' | 'box';
  /** `body` berarti warna badannya. */
  color: string;
  at: Triple;
  size: Triple;
  turn?: Triple;
  /** Tabung: lebar ujung atas dibanding bawah. */
  top?: number;
  /** Cincin: tebalnya dibanding jari-jarinya, dan apakah hanya setengah lingkaran. */
  thin?: number;
  half?: boolean;
  /** Kotak: jari-jari sudutnya. */
  round?: number;
}

const { colors, body, people, robot } = data as unknown as {
  colors: string[];
  body: [number, number][];
  people: { skin: string; parts: Part[] }[];
  robot: Part[];
};
export { body as BODY_PROFILE, colors as LOOK_COLORS, people as PEOPLE, robot as ROBOT };

export interface Look {
  kind: 'person' | 'bot';
  /** Nomor warna badan, dan untuk orang juga nomor rupanya. */
  index: number;
}

/** Orang mengambil warna dari depan dan bot dari belakang, jadi di satu meja tidak ada yang kembar. */
const personLook = (order: number): Look => ({ kind: 'person', index: order % colors.length });
export const botLook = (order: number): Look => ({ kind: 'bot', index: colors.length - 1 - (order % colors.length) });

export function looksOf(players: readonly Pick<PlayerView, 'id' | 'bot'>[]): Map<string, Look> {
  let people = 0;
  let bots = 0;
  return new Map(players.map((player) => [player.id, player.bot === null ? personLook(people++) : botLook(bots++)]));
}
