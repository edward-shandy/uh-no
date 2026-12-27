import {
  BOT_LEVELS, COLORS, MAX_PLAYERS, MAX_TOURNAMENT_PLAYERS,
  type Action, type BotLevel, type Card, type Color, type RuleError,
} from '@uh-no/rules';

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
  | { type: 'heckle'; kind: HeckleKind }
  /** Reaksi dari yang duduk di meja. */
  | { type: 'emote'; kind: EmoteKind }
  /** Atur jumlah dan tingkat bot. Hanya untuk host, di antara dua ronde. */
  | { type: 'bots'; count: number; level: BotLevel }
  /** Main otomatis: server yang menggerakkan sampai dimatikan atau pemainnya bertindak sendiri. */
  | { type: 'auto'; on: boolean }
  /** Masuk atau keluar obrolan suara. */
  | { type: 'voice'; on: boolean }
  /** Pesan antar browser untuk menyambungkan suara. Diteruskan apa adanya ke nomor `to`. */
  | { type: 'rtc'; to: number; data: object };

/** Hanya tampilan dan suara di layar semua orang; tidak pernah mengubah permainan. */
export const HECKLE_KINDS = ['tomato', 'smoke', 'horn'] as const;
export type HeckleKind = (typeof HECKLE_KINDS)[number];

export const EMOTE_KINDS = ['laugh', 'cry', 'angry', 'shock', 'clap', 'fire'] as const;
export type EmoteKind = (typeof EMOTE_KINDS)[number];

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
  | 'cannot-emote'
  | 'call-full'
  | 'too-soon';

export type ServerMessage =
  /** Token hanya dikirim ke pemiliknya; dipakai untuk kembali ke kursi yang sama. */
  | { type: 'joined'; playerId: string; token: string }
  | { type: 'state'; view: RoomView }
  /** Sekali lewat: yang sedang terputus tidak perlu melihatnya. */
  | { type: 'heckle'; kind: HeckleKind; playerId: string }
  | { type: 'emote'; kind: EmoteKind; playerId: string }
  /** Jawaban untuk yang masuk obrolan suara: server yang membantu dua browser saling menemukan. */
  | { type: 'call'; iceServers: IceServer[] }
  | { type: 'rtc'; from: number; data: object }
  | { type: 'error'; error: RoomError };

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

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

export interface PlayerView {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  /** Tingkat bot, atau null kalau orang. */
  bot: BotLevel | null;
  /** Sedang main otomatis. */
  auto: boolean;
  /** Nomor di obrolan suara, baru tiap kali masuk. null kalau tidak ikut. */
  voice: number | null;
}

export interface RoomView {
  code: string;
  youId: string;
  hostId: string | null;
  players: PlayerView[];
  /** Terisi kalau ada yang sudah mencapai skor target. */
  championId: string | null;
  /** Meja sendiri, atau meja final untuk semua orang. */
  game: GameView | null;
  tournament: TournamentView | null;
  event: RoomEvent | null;
}

export const TARGET_SCORE = 500;
export const TURN_MS = 30_000;
/** Batas satu ronde turnamen, supaya meja lain tidak menunggu terlalu lama. */
export const ROUND_MS = 8 * 60_000;
/** Jeda sebelum final, supaya hasil babak pertama sempat dilihat. */
export const FINAL_DELAY_MS = 15_000;
/** Jeda antar gangguan dari penonton yang sama. */
export const HECKLE_COOLDOWN_MS = 10_000;
/** Jeda antar gangguan dari siapa pun, supaya belasan penonton tidak bisa menutupi meja terus-menerus. */
export const HECKLE_GAP_MS = 3000;
export const EMOTE_GAP_MS = 1200;
/** Giliran yang terlewat berturut-turut sebelum pemain yang masih tersambung dimainkan otomatis. */
export const MISSES_TO_AUTO = 2;
/** Tidak termasuk bot. */
export const MAX_ROOM_PLAYERS = MAX_TOURNAMENT_PLAYERS;
export const MAX_BOTS = MAX_PLAYERS - 1;
/** Tiap orang tersambung langsung ke semua orang lain, jadi dibatasi satu meja penuh. */
export const MAX_CALL = MAX_PLAYERS;
export const MAX_NAME_LENGTH = 16;
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z]{4}$/;

/** Dijawab otomatis oleh Cloudflare tanpa membangunkan room. */
export const PING = 'ping';
export const PONG = 'pong';

/** Kode tutup WebSocket yang berarti client jangan menyambung ulang. */
export const CLOSE = { replaced: 4001, roomFull: 4003, roomNotFound: 4004 } as const;

const MAX_MESSAGE_LENGTH = 1000;
/** Tawaran sambungan suara jauh lebih panjang dari pesan lain. */
const MAX_RTC_LENGTH = 16_000;

/** Pesan dari client tidak bisa dipercaya, jadi dibangun ulang dari field yang dikenal saja. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_RTC_LENGTH) return null;
  const message = parseObject(raw);
  if (!message || (message.type !== 'rtc' && raw.length > MAX_MESSAGE_LENGTH)) return null;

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
    case 'emote': {
      const kind = EMOTE_KINDS.find((candidate) => candidate === message.kind);
      return kind ? { type: 'emote', kind } : null;
    }
    case 'bots': {
      const { count } = message;
      const level = BOT_LEVELS.find((candidate) => candidate === message.level);
      if (!level || typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > MAX_BOTS) return null;
      return { type: 'bots', count, level };
    }
    case 'auto':
    case 'voice':
      return typeof message.on === 'boolean' ? { type: message.type, on: message.on } : null;
    case 'rtc':
      return typeof message.to === 'number' && isObject(message.data) ? { type: 'rtc', to: message.to, data: message.data } : null;
    default:
      return null;
  }
}

/** Bot yang ikut main: mengisi kursi kosong sampai satu meja penuh, dan tidak ikut turnamen. */
export function seatedBots(people: number, bots: number): number {
  return Math.max(0, Math.min(bots, MAX_PLAYERS - people));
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
