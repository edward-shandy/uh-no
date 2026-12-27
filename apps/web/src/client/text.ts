import type { BotLevel, Card, Color } from '@uh-no/rules';
import type { EmoteKind, HeckleKind, RoomError, RoomEvent } from '../shared/protocol.ts';
import type { Graphics } from './graphics.ts';
import type { EndReason } from './useRoom.ts';
import type { VoiceState } from './voice/voice.ts';

/** Semua nama tema ada di sini, kecuali nama bot (`shared/bot-names.ts`). */
export const COLOR_NAMES: Record<Color, string> = { green: 'Sayur', red: 'Daging', blue: 'Laut', yellow: 'Bumbu' };

const ACTION_NAMES: Record<Exclude<Card['kind'], 'number'>, string> = {
  skip: 'Kompor Mati',
  reverse: 'Putar Meja',
  draw2: 'Tambah Pesanan',
  wild: 'Koki Pilih',
  wild4: 'Kompor Meledak',
};

export function actionName(card: Card): string | null {
  return card.kind === 'number' ? null : ACTION_NAMES[card.kind];
}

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
      return `${who} teriak “Siap!”`;
    case 'catch':
      return `${who} menangkap ${nameOf(event.targetId ?? '')} yang lupa “Siap!”.${others}`;
  }
}

export const HECKLE_ACTIONS: Record<HeckleKind, string> = { tomato: 'Lempar tomat', smoke: 'Kasih asap', pan: 'Pukul panci' };
export const HECKLE_EVENTS: Record<HeckleKind, string> = { tomato: 'lempar tomat!', smoke: 'bikin asap!', pan: 'pukul panci!' };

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

export const HELP_TEXT = [
  'Habiskan kartumu duluan. Buang kartu yang warna, angka, atau gambarnya sama dengan kartu teratas.',
  'Nggak ada yang cocok? Ambil 1 kartu. Kalau kartu itu cocok, boleh langsung dibuang.',
  `${ACTION_NAMES.skip} melewati pemain berikutnya, ${ACTION_NAMES.reverse} membalik arah, dan ${ACTION_NAMES.draw2} memberinya 2 kartu.`,
  `${ACTION_NAMES.wild} bebas pilih warna. ${ACTION_NAMES.wild4} juga, plus 4 kartu untuk pemain berikutnya.`,
  'Tinggal 1 kartu? Cepat tekan “Siap!”. Kalau lupa, lawan bisa menekan “Kena!” dan kamu ambil 2 kartu.',
  'Punya kartu yang persis sama dengan kartu teratas? Rebut, walau bukan giliranmu.',
  'Pemenang ronde dapat poin dari sisa kartu lawan. Yang duluan sampai 500 jadi juara.',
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
