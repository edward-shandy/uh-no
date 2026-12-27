import { COLORS, MAX_TOURNAMENT_PLAYERS, type Action, type Card, type Color, type RuleError } from '@uh-no/rules';

/** Isi semua pesan antara client dan server. */

type WithoutPlayer<T> = T extends unknown ? Omit<T, 'playerId'> : never;
/** Aksi dari client. Tanpa playerId: server mengisinya dari koneksi. */
export type PlayerAction = WithoutPlayer<Action>;

export type ClientMessage =
  | { type: 'join'; name: string; token?: string }
  /** Mulai ronde pertama atau ronde berikutnya. Hanya untuk host. */
  | { type: 'start' }
  | { type: 'action'; action: PlayerAction }
  /** Gangguan dari penonton. */
  | { type: 'heckle'; kind: HeckleKind };

/** Hanya tampilan dan suara di layar semua orang; tidak pernah mengubah permainan. */
export const HECKLE_KINDS = ['tomato', 'smoke', 'pan'] as const;
export type HeckleKind = (typeof HECKLE_KINDS)[number];

export type RoomError =
  | RuleError
  | 'bad-message'
  | 'not-joined'
  | 'room-not-found'
  | 'room-full'
  | 'not-host'
  | 'not-enough-players'
  | 'round-in-progress'
  | 'no-game'
  | 'cannot-heckle'
  | 'too-soon';

export type ServerMessage =
  /** Token hanya dikirim ke pemiliknya; dipakai untuk kembali ke kursi yang sama. */
  | { type: 'joined'; playerId: string; token: string }
  | { type: 'state'; view: RoomView }
  /** Sekali lewat: yang sedang terputus tidak perlu melihatnya. */
  | { type: 'heckle'; kind: HeckleKind; playerId: string }
  | { type: 'error'; error: RoomError };

/** Kejadian terakhir di meja, untuk ditampilkan ke semua orang. */
export interface RoomEvent {
  /** Pembeda kejadian baru dari kiriman ulang kejadian yang sama. */
  seq: number;
  kind: 'start' | 'timeout' | PlayerAction['type'];
  playerId: string;
  /** Hanya untuk kartu yang dibuang. Kartu yang diambil tidak pernah disebut. */
  card?: Card;
  targetId?: string;
  /** Kartunya dibuang di luar giliran. */
  jumpIn?: true;
  /** Pemain yang jumlah kartunya bertambah. */
  drew: { playerId: string; count: number }[];
}

export interface GameView {
  /** Urutan duduk. */
  seats: { id: string; cardCount: number; ready: boolean }[];
  turnId: string;
  /** Sisa waktu saat pesan dikirim, bukan jam server, supaya jam HP yang meleset tidak berpengaruh. */
  turnMsLeft: number | null;
  direction: 1 | -1;
  topCard: Card;
  activeColor: Color;
  drawPileCount: number;
  /** Kartu penerima pesan ini saja. */
  hand: Card[];
  options: { play: number[]; draw: boolean; pass: boolean; ready: boolean; catch: string[] };
  result: { winnerId: string; points: number } | null;
}

/** Turnamen yang sedang atau terakhir berjalan. */
export interface TournamentView {
  stage: 'heats' | 'final';
  tables: {
    /** Meja yang sudah selesai diurutkan sesuai peringkat; yang masih main hanya menurut jumlah kartu. */
    standings: { id: string; cardCount: number }[];
    done: boolean;
  }[];
  /** Index meja penerima pesan ini; null kalau ia hanya menonton. */
  yourTable: number | null;
  roundMsLeft: number | null;
  /** Hitung mundur ke final setelah semua meja selesai. */
  finalMsLeft: number | null;
}

export interface RoomView {
  code: string;
  youId: string;
  hostId: string | null;
  players: { id: string; name: string; score: number; connected: boolean }[];
  /** Terisi kalau ada yang sudah mencapai skor target. */
  championId: string | null;
  /** Meja sendiri, atau meja final untuk semua orang. */
  game: GameView | null;
  tournament: TournamentView | null;
  event: RoomEvent | null;
}

export const TARGET_SCORE = 500;
export const TURN_MS = 20_000;
/** Batas satu ronde turnamen, supaya meja lain tidak menunggu terlalu lama. */
export const ROUND_MS = 8 * 60_000;
/** Jeda sebelum final, supaya hasil babak pertama sempat dilihat. */
export const FINAL_DELAY_MS = 15_000;
/** Jeda antar gangguan dari penonton yang sama. */
export const HECKLE_COOLDOWN_MS = 10_000;
/** Jeda antar gangguan dari siapa pun, supaya belasan penonton tidak bisa menutupi meja terus-menerus. */
export const HECKLE_GAP_MS = 3000;
export const MAX_ROOM_PLAYERS = MAX_TOURNAMENT_PLAYERS;
export const MAX_NAME_LENGTH = 16;
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z]{4}$/;

/** Dijawab otomatis oleh Cloudflare tanpa membangunkan room. */
export const PING = 'ping';
export const PONG = 'pong';

/** Kode tutup WebSocket yang berarti client jangan menyambung ulang. */
export const CLOSE = { replaced: 4001, roomFull: 4003, roomNotFound: 4004 } as const;

const MAX_MESSAGE_LENGTH = 1000;

/** Pesan dari client tidak bisa dipercaya, jadi dibangun ulang dari field yang dikenal saja. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_LENGTH) return null;
  const message = parseObject(raw);
  if (!message) return null;

  switch (message.type) {
    case 'join': {
      const name = typeof message.name === 'string' ? cleanName(message.name) : '';
      if (!name) return null;
      return { type: 'join', name, ...(typeof message.token === 'string' && { token: message.token }) };
    }
    case 'start':
      return { type: 'start' };
    case 'action': {
      const action = parseAction(message.action);
      return action && { type: 'action', action };
    }
    case 'heckle': {
      const kind = HECKLE_KINDS.find((candidate) => candidate === message.kind);
      return kind ? { type: 'heckle', kind } : null;
    }
    default:
      return null;
  }
}

export function cleanName(name: string): string {
  const visible = name.replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...visible].slice(0, MAX_NAME_LENGTH).join('').trim();
}

function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function parseAction(value: unknown): PlayerAction | null {
  if (!isObject(value)) return null;
  switch (value.type) {
    case 'play': {
      if (typeof value.cardId !== 'number') return null;
      const color = COLORS.find((candidate) => candidate === value.color);
      return { type: 'play', cardId: value.cardId, ...(color && { color }) };
    }
    case 'draw':
    case 'pass':
    case 'ready':
      return { type: value.type };
    case 'catch':
      return typeof value.targetId === 'string' ? { type: 'catch', targetId: value.targetId } : null;
    default:
      return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
