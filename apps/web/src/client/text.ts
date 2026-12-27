import type { BotLevel, Card, Color } from '@uh-no/rules';
import type { EmoteKind, HeckleKind, RoomError, RoomEvent } from '../shared/protocol.ts';
import type { Graphics } from './graphics.ts';
import type { EndReason } from './useRoom.ts';
import type { VoiceState } from './voice/voice.ts';

/** Semua istilah kartu ada di sini. Nama bot ada di `shared/bot-names.ts`. */
export const COLOR_NAMES: Record<Color, string> = { green: 'Hijau', red: 'Merah', blue: 'Biru', yellow: 'Kuning' };

const ACTION_NAMES: Record<Exclude<Card['kind'], 'number'>, string> = {
  skip: 'Skip',
  reverse: 'Reverse',
  draw2: '+2',
  wild: 'Wild',
  wild4: '+4',
};

export function cardName(card: Card): string {
  if (card.kind === 'number') return `${COLOR_NAMES[card.color]} ${card.value}`;
  return 'color' in card ? `${ACTION_NAMES[card.kind]} ${COLOR_NAMES[card.color]}` : ACTION_NAMES[card.kind];
}

export function describeEvent(event: RoomEvent, nameOf: (id: string) => string): string {
  const who = nameOf(event.playerId);
  const others = event.drew
    .filter((entry) => entry.playerId !== event.playerId)
    .map((entry) => ` ${nameOf(entry.playerId)} ambil ${entry.count}.`)
    .join('');
  switch (event.kind) {
    case 'start':
      return `Ronde dimulai. ${who} jalan duluan.`;
    case 'play':
      return `${event.jumpIn ? 'Rebutan! ' : ''}${who} buang ${event.card ? cardName(event.card) : 'kartu'}.${others}`;
    case 'timeout':
      return event.drew.length > 0 ? `Waktu ${who} habis, ambil 1 kartu.` : `Waktu ${who} habis.`;
    case 'draw':
      return event.drew.length > 0 ? `${who} ambil 1 kartu.` : `Kartu habis, ${who} lewat.`;
    case 'pass':
      return `${who} menyimpan kartunya.`;
    case 'ready':
      return `${who} teriak “Uh No!”`;
    case 'catch':
      return `${who} menangkap ${nameOf(event.targetId ?? '')} yang lupa “Uh No!”.${others}`;
  }
}

export const HECKLE_ACTIONS: Record<HeckleKind, string> = { tomato: 'Lempar tomat', smoke: 'Kasih asap', horn: 'Tiup terompet' };
export const HECKLE_EVENTS: Record<HeckleKind, string> = { tomato: 'lempar tomat!', smoke: 'bikin asap!', horn: 'tiup terompet!' };

export const EMOTE_TEXT: Record<EmoteKind, { symbol: string; label: string }> = {
  laugh: { symbol: '😂', label: 'Ketawa' },
  cry: { symbol: '😭', label: 'Nangis' },
  angry: { symbol: '😡', label: 'Marah' },
  shock: { symbol: '😱', label: 'Kaget' },
  clap: { symbol: '👏', label: 'Tepuk tangan' },
  fire: { symbol: '🔥', label: 'Panas' },
};

export const BOT_LEVEL_TEXT: Record<BotLevel, string> = { easy: 'Mudah', normal: 'Normal', hard: 'Susah' };
export const GRAPHICS_TEXT: Record<Graphics, string> = { auto: 'Auto', high: 'Tinggi', medium: 'Sedang', low: 'Rendah', '2d': '2D' };

/** `action`: yang terjadi kalau tombolnya disentuh. `word`: keadaan sekarang. */
export const VOICE_TEXT: Record<VoiceState, { action: string; word: string }> = {
  off: { action: 'Gabung obrolan suara', word: 'Gabung obrolan suara' },
  connecting: { action: 'Menyambungkan suara', word: 'Menyambungkan…' },
  live: { action: 'Bisukan mikrofon', word: 'Mikrofon nyala' },
  muted: { action: 'Bunyikan mikrofon', word: 'Mikrofon bisu' },
  listening: { action: 'Mikrofon tidak bisa dipakai, jadi kamu hanya mendengar. Keluar dari obrolan', word: 'Hanya mendengar' },
};

/** Yang dikatakan para bot tentang cara mainnya. */
export const BOT_LEVEL_TALK: Record<BotLevel, string> = {
  easy: 'Kami asal buang kartu, dan sering lupa teriak.',
  normal: 'Kami simpan Wild buat saat genting, dan suka merebut giliran.',
  hard: 'Kami ingat kartu yang sudah keluar, dan jarang lengah.',
};

interface Rule {
  title: string;
  text: string;
  /** Contoh kartunya. */
  cards: Card[];
  /** Dengan balon “Uh No!” di sebelah kartunya. */
  shout?: boolean;
}

export const RULES: Rule[] = [
  {
    title: 'Samakan warna atau angkanya.',
    text: 'Buang kartu yang warna, angka, atau gambarnya sama dengan kartu teratas. Nggak ada? Ambil 1, dan kalau cocok boleh langsung dibuang.',
    cards: [{ id: 0, kind: 'number', color: 'red', value: 7 }, { id: 1, kind: 'number', color: 'blue', value: 7 }],
  },
  {
    title: 'Ganggu pemain berikutnya.',
    text: `${ACTION_NAMES.skip} melewatinya, ${ACTION_NAMES.reverse} membalik arah, dan ${ACTION_NAMES.draw2} memberinya 2 kartu lalu melewatinya.`,
    cards: [{ id: 0, kind: 'skip', color: 'yellow' }, { id: 1, kind: 'reverse', color: 'green' }, { id: 2, kind: 'draw2', color: 'red' }],
  },
  {
    title: 'Ganti warnanya.',
    text: `${ACTION_NAMES.wild} cocok dengan kartu apa pun, dan kamu bebas pilih warna. ${ACTION_NAMES.wild4} juga, dan pemain berikutnya ambil 4 kartu lalu dilewati.`,
    cards: [{ id: 0, kind: 'wild' }, { id: 1, kind: 'wild4' }],
  },
  {
    title: 'Tinggal 1 kartu? Teriak!',
    text: 'Cepat tekan “Uh No!”. Kalau lupa, lawan bisa menekan “Kena!” dan kamu ambil 2 kartu.',
    cards: [{ id: 0, kind: 'number', color: 'green', value: 3 }],
    shout: true,
  },
  {
    title: 'Rebut giliran.',
    text: 'Punya kartu yang persis sama dengan kartu teratas? Buang langsung, walau bukan giliranmu.',
    cards: [{ id: 0, kind: 'number', color: 'blue', value: 4 }, { id: 1, kind: 'number', color: 'blue', value: 4 }],
  },
  {
    title: 'Kumpulkan 500 poin.',
    text: 'Pemenang ronde dapat poin dari sisa kartu lawan: angka sesuai angkanya, kartu gambar 20 poin, dan kartu hitam 50 poin.',
    cards: [{ id: 0, kind: 'number', color: 'yellow', value: 9 }, { id: 1, kind: 'skip', color: 'blue' }, { id: 2, kind: 'wild4' }],
  },
];

export const INSTALL_STEPS = {
  apple: ['Ketuk tombol Bagikan. Di iPhone baru, tombolnya ada di menu di sebelah alamat.', 'Pilih “Tambah ke Layar Utama”.', 'Buka Uh No! dari layar utama.'],
  other: ['Buka menu browser.', 'Pilih “Tambahkan ke layar utama” atau “Instal aplikasi”.', 'Buka Uh No! dari layar utama.'],
};

const ERRORS: Partial<Record<RoomError, string>> = {
  'not-your-turn': 'Keduluan, gilirannya sudah pindah.',
  'card-not-playable': 'Kartu itu nggak cocok.',
  'cannot-catch': 'Telat, dia sudah aman.',
  'cannot-call-ready': 'Telat, kamu sudah ketahuan.',
  'not-enough-players': 'Butuh minimal 2 orang yang tersambung.',
  'cannot-heckle': 'Mejanya sudah selesai.',
  'too-soon': 'Sabar, tunggu sebentar lagi.',
  'call-full': 'Obrolan suara sudah penuh, maksimal 10 orang.',
  'not-host': 'Hanya host yang bisa memulai.',
};

export function errorText(error: RoomError): string {
  return ERRORS[error] ?? 'Aksi itu nggak bisa dilakukan sekarang.';
}

export const END_TEXT: Record<EndReason, { title: string; body: string }> = {
  replaced: { title: 'Dibuka di tempat lain', body: 'Kursimu sekarang dipakai di tab atau jendela lain.' },
  roomFull: { title: 'Room penuh', body: 'Satu room maksimal 20 orang.' },
  roomNotFound: { title: 'Room nggak ketemu', body: 'Cek lagi kodenya, atau bikin room baru.' },
};
