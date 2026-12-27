import type { Card, Color } from '@uh-no/rules';
import type { HeckleKind, RoomError, RoomEvent } from '../shared/protocol.ts';
import type { EndReason } from './useRoom.ts';

/** Semua nama tema ada di sini; ganti tema cukup ubah file ini dan ikonnya. */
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

const ERRORS: Partial<Record<RoomError, string>> = {
  'not-your-turn': 'Keduluan, gilirannya sudah pindah.',
  'card-not-playable': 'Kartu itu nggak cocok.',
  'cannot-catch': 'Telat, dia sudah aman.',
  'cannot-call-ready': 'Telat, kamu sudah ketahuan.',
  'not-enough-players': 'Butuh minimal 2 orang yang tersambung.',
  'cannot-heckle': 'Mejanya sudah selesai.',
  'too-soon': 'Sabar, tunggu sebentar lagi.',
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
