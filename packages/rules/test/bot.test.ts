import { describe, expect, test } from 'vitest';
import {
  BOT_LEVELS, applyAction, botJumpIn, botTurn, createGame, legalActions, timeoutTurn,
  type BotLevel, type Card, type GameState,
} from '../src/index.ts';
import { initRandom, nextRandom, shuffle } from '../src/random.ts';

const MAX_STEPS = 20_000;

/** Mainkan sampai tamat. Tiap langkah boleh diperiksa lewat `check`. */
function playGame(levels: BotLevel[], seed: number, check?: (state: GameState, level: BotLevel, roll: number) => void): string {
  let random = initRandom([seed, 0xb07, 7, 1]);
  const roll = () => {
    const next = nextRandom(random);
    random = next.state;
    return next.value;
  };
  let state = createGame(levels.map((_, i) => `${i}`), [seed, 5, 0, 1]);
  for (let step = 0; step < MAX_STEPS; step++) {
    const { id } = state.players[state.turn]!;
    const level = levels[Number(id)]!;
    const value = roll();
    check?.(state, level, value);
    const action = botTurn(state, id, level, value);
    const result = applyAction(state, action!);
    if (!result.ok) throw new Error(`${level}: ${result.error}`);
    state = result.state;
    if (state.winnerId !== null) return state.winnerId;
    // Semua ingat menekan "Uh No!", supaya yang diukur hanya pilihan kartunya.
    for (const player of state.players) {
      const ready = applyAction(state, { type: 'ready', playerId: player.id });
      if (ready.ok) state = ready.state;
    }
  }
  throw new Error(`Game ${seed} tidak tamat`);
}

/** Tukar semua kartu yang tidak terlihat oleh pemain ini. */
function shuffleHidden(state: GameState, viewer: number, seed: number): GameState {
  const others = state.players.filter((_, i) => i !== viewer);
  let hidden: Card[] = shuffle([...state.drawPile, ...others.flatMap((player) => player.hand)], [seed, 1, 2, 3]).items;
  const take = (count: number) => {
    const taken = hidden.slice(0, count);
    hidden = hidden.slice(count);
    return taken;
  };
  const players = state.players.map((player, i) => (i === viewer ? player : { ...player, hand: take(player.hand.length) }));
  return { ...state, players, drawPile: hidden };
}

describe('bot', () => {
  test.each(BOT_LEVELS)('%s: selalu memilih aksi yang sah dan gamenya tamat', (level) => {
    for (let seed = 0; seed < 90; seed++) playGame(Array.from({ length: 2 + (seed % 9) }, () => level), seed);
  });

  test('tidak mengintip: kartu lawan dan isi dek tidak mengubah pilihannya', () => {
    let checked = 0;
    for (let seed = 0; seed < 40; seed++) {
      playGame(['easy', 'normal', 'hard', 'hard'], seed, (state, level, roll) => {
        const { id } = state.players[state.turn]!;
        for (const other of [1, 2]) {
          expect(botTurn(shuffleHidden(state, state.turn, other), id, level, roll)).toEqual(botTurn(state, id, level, roll));
        }
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(1000);
  });

  test('bot susah lebih sering menang dari bot biasa, dan bot biasa dari bot mudah', () => {
    const winRate = (level: BotLevel, rival: BotLevel) => {
      let wins = 0;
      const games = 1500;
      for (let seed = 0; seed < games; seed++) {
        // Tempat duduk bergantian, karena yang jalan duluan sedikit diuntungkan.
        const levels: BotLevel[] = seed % 2 ? [level, rival] : [rival, level];
        if (levels[Number(playGame(levels, seed))] === level) wins++;
      }
      return wins / games;
    };
    const [normal, hard] = [winRate('normal', 'easy'), winRate('hard', 'normal')];
    expect(normal).toBeGreaterThan(0.53);
    expect(hard).toBeGreaterThan(0.5);
  });

  test('diam kalau bukan gilirannya atau gamenya sudah selesai', () => {
    const state = createGame(['a', 'b'], [1, 2, 3, 4]);
    expect(botTurn(state, 'b', 'hard', 0)).toBeNull();
    expect(botTurn({ ...state, winnerId: 'b' }, 'a', 'hard', 0)).toBeNull();
    expect(botTurn(state, 'orang lain', 'hard', 0)).toBeNull();
  });

  test('menyela hanya dengan kartu yang persis sama, dan hanya di luar giliran', () => {
    const state = createGame(['a', 'b'], [1, 2, 3, 4]);
    const same = { ...state.discardPile.at(-1)!, id: 999 };
    const [a, b] = state.players;
    const rigged = { ...state, players: [{ ...a!, hand: [same, ...a!.hand] }, { ...b!, hand: [...b!.hand, same] }] };
    expect(botJumpIn(rigged, 'b')).toEqual({ type: 'play', playerId: 'b', cardId: 999 });
    expect(legalActions(rigged, 'b')).toContainEqual(botJumpIn(rigged, 'b'));
    expect(botJumpIn(rigged, 'a')).toBeNull();
    expect(botJumpIn(timeoutTurn(rigged), 'b')).toBeNull();
  });

  test('menyerang lawan yang hampir menang', () => {
    const state = createGame(['a', 'b'], [1, 2, 3, 4]);
    const hand: Card[] = [{ id: 901, kind: 'number', color: 'red', value: 1 }, { id: 902, kind: 'number', color: 'red', value: 2 }, { id: 903, kind: 'draw2', color: 'red' }];
    const rigged: GameState = {
      ...state, activeColor: 'red', discardPile: [{ id: 900, kind: 'number', color: 'red', value: 9 }],
      players: [{ ...state.players[0]!, hand }, { ...state.players[1]!, hand: [{ id: 904, kind: 'wild' }] }],
    };
    for (const level of ['normal', 'hard'] as const) expect(botTurn(rigged, 'a', level, 0)).toMatchObject({ cardId: 903 });
  });
});
