import { describe, expect, test } from 'vitest';
import {
  MAX_PLAYERS, createGame, endRound, finalists, splitIntoTables, standings,
  type Card, type GameState, type RandomState,
} from '../src/index.ts';

const SEED: RandomState = [1, 2, 3, 4];
const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`);
const number = (value: number): Card => ({ id: value, kind: 'number', color: 'red', value });

function gameWith(hands: Record<string, Card[]>): GameState {
  const players = Object.entries(hands).map(([id, hand]) => ({ id, hand, ready: false }));
  return { ...createGame(Object.keys(hands), SEED), players };
}

describe('pembagian meja', () => {
  test.each([
    [2, [2]], [10, [10]], [11, [4, 4, 3]], [12, [4, 4, 4]], [13, [5, 4, 4]], [14, [5, 5, 4]], [15, [5, 5, 5]],
    [16, [4, 4, 4, 4]], [17, [5, 4, 4, 4]], [18, [5, 5, 4, 4]], [19, [5, 5, 5, 4]], [20, [5, 5, 5, 5]],
  ])('%i pemain', (count, sizes) => {
    const tables = splitIntoTables(ids(count), SEED);
    expect(tables.map((table) => table.length)).toEqual(sizes);
    expect(tables.flat().toSorted()).toEqual(ids(count).toSorted());
    if (tables.length > 1) expect(tables.length * 2).toBeLessThanOrEqual(MAX_PLAYERS);
  });

  test('susunannya diacak', () => {
    expect(splitIntoTables(ids(20), SEED)).not.toEqual(splitIntoTables(ids(20), [5, 6, 7, 8]));
  });
});

describe('peringkat', () => {
  test('kartu paling sedikit dulu, lalu nilai kartu paling kecil', () => {
    const game = gameWith({
      banyak: [number(0), number(1), number(2)],
      mahal: [{ id: 90, kind: 'wild' }],
      murah: [number(9)],
      sedang: [{ id: 91, kind: 'skip', color: 'red' }],
    });
    expect(standings(game).map((player) => player.id)).toEqual(['murah', 'sedang', 'mahal', 'banyak']);
  });

  test('waktu habis: peringkat teratas menang; ronde yang sudah selesai tidak berubah', () => {
    const ended = endRound(gameWith({ a: [number(5)], b: [number(4)] }));
    expect(ended.winnerId).toBe('b');
    expect(endRound(ended)).toBe(ended);
  });

  test('final berisi dua teratas tiap meja, juara meja jalan duluan', () => {
    const table = (prefix: string) => gameWith({
      [`${prefix}3`]: [number(1), number(2), number(3)], [`${prefix}1`]: [], [`${prefix}2`]: [number(1)],
    });
    expect(finalists([table('a'), table('b'), table('c')])).toEqual(['a1', 'b1', 'c1', 'a2', 'b2', 'c2']);
  });
});
