import { expect, test } from 'vitest';
import {
  MAX_PLAYERS, MIN_PLAYERS, applyAction, createDeck, createGame, legalActions, timeoutTurn,
  type GameState,
} from '../src/index.ts';
import { initRandom, nextRandom } from '../src/random.ts';

const GAMES = 1000;
/** Game terpanjang sekitar 3.300 langkah; kalau batas ini terlewati berarti game macet. */
const MAX_STEPS = 20_000;
const TIMEOUT_CHANCE = 0.03;
/** Bot kadang mengambil atau menyimpan kartu walau bisa membuang. Terlalu sering membuat game sangat panjang. */
const HOLD_BACK_CHANCE = 0.1;
const DECK_SIZE = createDeck().length;

/** Cek yang harus selalu benar, apa pun aksinya. */
function assertValid(state: GameState): void {
  const ids = new Set<number>();
  let total = 0;
  for (const pile of [state.drawPile, state.discardPile, ...state.players.map((player) => player.hand)]) {
    total += pile.length;
    for (const card of pile) ids.add(card.id);
  }
  if (total !== DECK_SIZE || ids.size !== DECK_SIZE) throw new Error(`Kartu hilang atau dobel: ${total}/${ids.size}`);
  if (!state.players[state.turn]) throw new Error(`Giliran di luar meja: ${state.turn}`);
  const top = state.discardPile.at(-1)!;
  if ('color' in top && top.color !== state.activeColor) throw new Error('Warna aktif beda dari kartu teratas');
  const emptyHanded = state.players.filter((player) => player.hand.length === 0).map((player) => player.id);
  if (emptyHanded.join() !== (state.winnerId ?? '')) throw new Error('Pemenang tidak cocok dengan tangan kosong');
}

function playRandomGame(gameNumber: number): GameState {
  let random = initRandom([gameNumber, 0xb07, 0, 1]);
  const roll = () => {
    const next = nextRandom(random);
    random = next.state;
    return next.value;
  };

  const playerCount = MIN_PLAYERS + (gameNumber % (MAX_PLAYERS - MIN_PLAYERS + 1));
  const ids = Array.from({ length: playerCount }, (_, i) => `bot${i}`);
  let state = createGame(ids, [gameNumber, 0, 0, 1]);
  assertValid(state);

  for (let steps = 1; steps <= MAX_STEPS; steps++) {
    if (roll() < TIMEOUT_CHANCE) {
      state = timeoutTurn(state);
    } else {
      let actions = ids.flatMap((id) => legalActions(state, id));
      if (actions.some((action) => action.type === 'play') && roll() >= HOLD_BACK_CHANCE) {
        actions = actions.filter((action) => action.type !== 'draw' && action.type !== 'pass');
      }
      const action = actions[Math.floor(roll() * actions.length)]!;
      const result = applyAction(state, action);
      if (!result.ok) throw new Error(`Aksi sah ditolak (${result.error}): ${JSON.stringify(action)}`);
      state = result.state;
    }
    assertValid(state);
    if (state.winnerId !== null) return state;
  }
  throw new Error(`Game ${gameNumber} tidak tamat dalam ${MAX_STEPS} langkah`);
}

test(`${GAMES} game antar bot acak tamat tanpa error`, { timeout: 120_000 }, () => {
  const gamesBySize = new Map<number, number>();
  for (let i = 0; i < GAMES; i++) {
    const state = playRandomGame(i);
    gamesBySize.set(state.players.length, (gamesBySize.get(state.players.length) ?? 0) + 1);
  }
  expect([...gamesBySize.keys()].sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
