import { MAX_PLAYERS, standings, type GameState } from './game.ts';
import { initRandom, shuffle, type RandomState } from './random.ts';

/** Turnamen: semua meja main satu ronde bersamaan, lalu yang teratas dari tiap meja bertemu di final. */

export const MAX_TOURNAMENT_PLAYERS = 20;
export const ADVANCE_PER_TABLE = 2;

/** 1 berarti cukup satu meja, tanpa turnamen. */
export function tableCount(playerCount: number): number {
  if (playerCount <= MAX_PLAYERS) return 1;
  return playerCount <= 15 ? 3 : 4;
}

/** Pemain diacak, lalu dibagi serata mungkin. */
export function splitIntoTables(playerIds: readonly string[], seed: RandomState): string[][] {
  const tables: string[][] = Array.from({ length: tableCount(playerIds.length) }, () => []);
  shuffle(playerIds, initRandom(seed)).items.forEach((id, i) => tables[i % tables.length]!.push(id));
  return tables;
}

/** Juara semua meja duduk duluan, disusul semua peringkat dua. */
export function finalists(tables: readonly GameState[]): string[] {
  return Array.from({ length: ADVANCE_PER_TABLE }, (_, rank) => tables.map((table) => standings(table)[rank]!.id)).flat();
}
