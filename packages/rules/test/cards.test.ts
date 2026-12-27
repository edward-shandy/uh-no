import { expect, test } from 'vitest';
import { COLORS, canJumpIn, canPlayOn, cardPoints, createDeck, type Card } from '../src/index.ts';

const count = (kind: Card['kind']) => createDeck().filter((card) => card.kind === kind).length;

test('isi dek lengkap', () => {
  const deck = createDeck();
  expect(deck).toHaveLength(108);
  expect(new Set(deck.map((card) => card.id)).size).toBe(108);
  expect(count('number')).toBe(76);
  expect(count('skip')).toBe(8);
  expect(count('reverse')).toBe(8);
  expect(count('draw2')).toBe(8);
  expect(count('wild')).toBe(4);
  expect(count('wild4')).toBe(4);
  for (const color of COLORS) {
    expect(deck.filter((card) => 'color' in card && card.color === color)).toHaveLength(25);
  }
});

test('nilai kartu', () => {
  expect(cardPoints({ id: 0, kind: 'number', color: 'red', value: 8 })).toBe(8);
  expect(cardPoints({ id: 0, kind: 'number', color: 'red', value: 0 })).toBe(0);
  for (const kind of ['skip', 'reverse', 'draw2'] as const) expect(cardPoints({ id: 0, kind, color: 'red' })).toBe(20);
  for (const kind of ['wild', 'wild4'] as const) expect(cardPoints({ id: 0, kind })).toBe(50);
});

const red5: Card = { id: 0, kind: 'number', color: 'red', value: 5 };
const redSkip: Card = { id: 1, kind: 'skip', color: 'red' };
const wild: Card = { id: 2, kind: 'wild' };

test.each<[string, Card, Card, boolean]>([
  ['warna sama', { id: 9, kind: 'number', color: 'red', value: 8 }, red5, true],
  ['angka sama', { id: 9, kind: 'number', color: 'blue', value: 5 }, red5, true],
  ['warna dan angka beda', { id: 9, kind: 'number', color: 'blue', value: 8 }, red5, false],
  ['aksi sama beda warna', { id: 9, kind: 'skip', color: 'blue' }, redSkip, true],
  ['aksi beda, warna beda', { id: 9, kind: 'reverse', color: 'blue' }, redSkip, false],
  ['aksi beda warna di atas angka', { id: 9, kind: 'draw2', color: 'blue' }, red5, false],
  ['pilih warna selalu boleh', { id: 9, kind: 'wild4' }, red5, true],
  ['cocok dengan warna pilihan', red5, wild, true],
  ['tidak cocok dengan warna pilihan', { id: 9, kind: 'number', color: 'blue', value: 5 }, wild, false],
])('%s', (_name, card, top, expected) => {
  expect(canPlayOn(card, top, 'red')).toBe(expected);
});

test.each<[string, Card, Card, boolean]>([
  ['angka dan warna sama', { id: 9, kind: 'number', color: 'red', value: 5 }, red5, true],
  ['angka sama, warna beda', { id: 9, kind: 'number', color: 'blue', value: 5 }, red5, false],
  ['warna sama, angka beda', { id: 9, kind: 'number', color: 'red', value: 8 }, red5, false],
  ['aksi dan warna sama', { id: 9, kind: 'skip', color: 'red' }, redSkip, true],
  ['aksi sama, warna beda', { id: 9, kind: 'skip', color: 'blue' }, redSkip, false],
  ['aksi di atas angka', { id: 9, kind: 'skip', color: 'red' }, red5, false],
  ['kartu pilih warna', { id: 9, kind: 'wild' }, wild, false],
])('rebutan: %s', (_name, card, top, expected) => {
  expect(canJumpIn(card, top)).toBe(expected);
});
