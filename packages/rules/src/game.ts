import { COLORS, canJumpIn, canPlayOn, cardPoints, createDeck, isWild, type Card, type Color } from './cards.ts';
import { initRandom, shuffle, type RandomState } from './random.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const STARTING_HAND = 7;
export const CATCH_PENALTY = 2;

export interface Player {
  readonly id: string;
  readonly hand: readonly Card[];
  /** Sudah menekan "Uh No!" untuk kartu terakhirnya. */
  readonly ready: boolean;
}

/** Isi lengkap satu meja, termasuk semua kartu rahasia. Jangan pernah dikirim ke client. */
export interface GameState {
  /** Urutan duduk; pemain pertama mulai duluan. */
  readonly players: readonly Player[];
  /** Index pemain yang sedang giliran. */
  readonly turn: number;
  /** Naik tiap giliran baru, juga kalau pemainnya kebetulan sama lagi. */
  readonly turnNumber: number;
  readonly direction: 1 | -1;
  /** Kartu teratas ada di akhir array, begitu juga discardPile. */
  readonly drawPile: readonly Card[];
  readonly discardPile: readonly Card[];
  /** Warna yang berlaku; beda dari kartu teratas kalau yang teratas kartu pilih warna. */
  readonly activeColor: Color;
  /** Kartu yang baru diambil di giliran ini dan masih boleh langsung dibuang. */
  readonly drawnCardId: number | null;
  readonly winnerId: string | null;
  readonly random: RandomState;
}

export type Action =
  /** Boleh di luar giliran kalau kartunya persis sama dengan kartu teratas (rebutan). */
  | { type: 'play'; playerId: string; cardId: number; color?: Color }
  | { type: 'draw'; playerId: string }
  /** Simpan kartu yang baru diambil dan akhiri giliran. */
  | { type: 'pass'; playerId: string }
  /** Tombol "Uh No!". Boleh di luar giliran. */
  | { type: 'ready'; playerId: string }
  /** Tangkap lawan yang lupa "Uh No!". Boleh di luar giliran. */
  | { type: 'catch'; playerId: string; targetId: string };

export type RuleError =
  | 'game-over'
  | 'unknown-player'
  | 'unknown-action'
  | 'not-your-turn'
  | 'card-not-in-hand'
  | 'card-not-playable'
  | 'color-required'
  | 'already-drew'
  | 'must-draw-first'
  | 'cannot-call-ready'
  | 'cannot-catch';

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: RuleError };

export function createGame(playerIds: readonly string[], seed: RandomState): GameState {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new RangeError(`Satu meja butuh ${MIN_PLAYERS}–${MAX_PLAYERS} pemain, bukan ${playerIds.length}`);
  }
  if (new Set(playerIds).size !== playerIds.length) throw new Error('Id pemain harus unik');

  const { items: pile, state: random } = shuffle(createDeck(), initRandom(seed));
  const players = playerIds.map((id) => ({ id, hand: pile.splice(-STARTING_HAND), ready: false }));

  // Kartu pembuka selalu kartu angka: ambil yang paling atas, sisanya tetap di tempat.
  const openingIndex = pile.findLastIndex((card) => card.kind === 'number');
  const [opening] = pile.splice(openingIndex, 1);
  if (opening?.kind !== 'number') throw new Error('Dek tidak punya kartu angka untuk pembuka');

  return {
    players,
    turn: 0,
    turnNumber: 1,
    direction: 1,
    drawPile: pile,
    discardPile: [opening],
    activeColor: opening.color,
    drawnCardId: null,
    winnerId: null,
    random,
  };
}

/**
 * Jalankan aksi pemain. State lama tidak diubah.
 * `action` boleh berasal dari client, tapi `playerId` harus diisi server dari koneksinya.
 */
export function applyAction(state: GameState, action: Action): ActionResult {
  if (state.winnerId !== null) return fail('game-over');
  const playerIndex = state.players.findIndex((player) => player.id === action.playerId);
  const player = state.players[playerIndex];
  if (!player) return fail('unknown-player');

  switch (action.type) {
    case 'ready':
      if (player.hand.length !== 1 || player.ready) return fail('cannot-call-ready');
      return ok({ ...state, players: state.players.with(playerIndex, { ...player, ready: true }) });
    case 'catch': {
      const targetIndex = state.players.findIndex((other) => other.id === action.targetId);
      const target = state.players[targetIndex];
      if (!target || target === player || !isCatchable(target)) return fail('cannot-catch');
      return ok(giveCards(state, targetIndex, CATCH_PENALTY));
    }
    case 'play':
      if (playerIndex === state.turn) return play(state, player, action.cardId, action.color);
      if (!player.hand.some((card) => card.id === action.cardId && canJumpIn(card, topCard(state)))) {
        return fail('not-your-turn');
      }
      // Giliran pindah ke perebut, dan permainan lanjut dari kursinya.
      return play({ ...state, turn: playerIndex, drawnCardId: null }, player, action.cardId, undefined);
    case 'draw':
    case 'pass':
      if (playerIndex !== state.turn) return fail('not-your-turn');
      return action.type === 'draw' ? draw(state) : pass(state);
    default:
      return fail('unknown-action');
  }
}

/**
 * Waktu giliran habis: ambil 1 kartu (kecuali sudah mengambil), lalu giliran pindah.
 * Sengaja bukan Action supaya client tidak bisa mengirimnya.
 */
export function timeoutTurn(state: GameState): GameState {
  if (state.winnerId !== null) return state;
  return advanceTurn(state.drawnCardId === null ? giveCards(state, state.turn, 1) : state);
}

/** Poin untuk pemenang ronde: total nilai kartu yang tersisa di tangan semua lawan. */
export function roundPoints(state: GameState): number {
  if (state.winnerId === null) return 0;
  return state.players.reduce((total, player) => total + handPoints(player), 0);
}

/** Peringkat: kartu paling sedikit, lalu total nilai paling kecil. Kalau masih sama, sesuai urutan duduk. */
export function standings(state: GameState): Player[] {
  return state.players.toSorted((a, b) => a.hand.length - b.hand.length || handPoints(a) - handPoints(b));
}

/** Waktu ronde habis: peringkat teratas saat itu menang. */
export function endRound(state: GameState): GameState {
  return state.winnerId === null ? { ...state, winnerId: standings(state)[0]!.id } : state;
}

function handPoints(player: Player): number {
  return player.hand.reduce((total, card) => total + cardPoints(card), 0);
}

/** Semua aksi sah untuk satu pemain saat ini, termasuk yang boleh di luar giliran. */
export function legalActions(state: GameState, playerId: string): Action[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.winnerId !== null) return [];

  const actions: Action[] = [];
  if (isCatchable(player)) actions.push({ type: 'ready', playerId });
  for (const other of state.players) {
    if (other !== player && isCatchable(other)) actions.push({ type: 'catch', playerId, targetId: other.id });
  }
  if (state.players[state.turn] !== player) {
    for (const card of player.hand) {
      if (canJumpIn(card, topCard(state))) actions.push({ type: 'play', playerId, cardId: card.id });
    }
    return actions;
  }

  for (const card of player.hand) {
    if (!isPlayable(state, card)) continue;
    if (isWild(card)) for (const color of COLORS) actions.push({ type: 'play', playerId, cardId: card.id, color });
    else actions.push({ type: 'play', playerId, cardId: card.id });
  }
  actions.push({ type: state.drawnCardId === null ? 'draw' : 'pass', playerId });
  return actions;
}

function play(state: GameState, player: Player, cardId: number, chosenColor: Color | undefined): ActionResult {
  const card = player.hand.find((candidate) => candidate.id === cardId);
  if (!card) return fail('card-not-in-hand');
  if (!isPlayable(state, card)) return fail('card-not-playable');

  const activeColor = isWild(card) ? chosenColor : card.color;
  if (!activeColor || !COLORS.includes(activeColor)) return fail('color-required');

  const hand = player.hand.filter((candidate) => candidate !== card);
  const played: GameState = {
    ...state,
    players: state.players.with(state.turn, { ...player, hand, ready: false }),
    discardPile: [...state.discardPile, card],
    activeColor,
    drawnCardId: null,
  };
  // Kartu habis langsung menang; efek kartu terakhir tidak dijalankan.
  if (hand.length === 0) return ok({ ...played, winnerId: player.id });

  switch (card.kind) {
    case 'number':
    case 'wild':
      return ok(advanceTurn(played));
    case 'skip':
      return ok(advanceTurn(played, 2));
    case 'reverse': {
      // Berdua, membalik arah tidak ada artinya, jadi efeknya sama dengan melewati lawan.
      const steps = played.players.length === 2 ? 2 : 1;
      return ok(advanceTurn({ ...played, direction: played.direction === 1 ? -1 : 1 }, steps));
    }
    case 'draw2':
      return ok(advanceTurn(giveCards(played, seatAfter(played, 1), 2), 2));
    case 'wild4':
      return ok(advanceTurn(giveCards(played, seatAfter(played, 1), 4), 2));
  }
}

function draw(state: GameState): ActionResult {
  if (state.drawnCardId !== null) return fail('already-drew');
  const before = state.players[state.turn]!.hand.length;
  const next = giveCards(state, state.turn, 1);
  // undefined kalau semua kartu sedang dipegang pemain; mengambil berarti melewati giliran.
  const drawn = next.players[state.turn]!.hand[before];
  if (drawn && isPlayable(next, drawn)) return ok({ ...next, drawnCardId: drawn.id });
  return ok(advanceTurn(next));
}

function pass(state: GameState): ActionResult {
  return state.drawnCardId === null ? fail('must-draw-first') : ok(advanceTurn(state));
}

/** Setelah mengambil kartu, hanya kartu itu yang boleh dibuang di giliran yang sama. */
function isPlayable(state: GameState, card: Card): boolean {
  if (state.drawnCardId !== null && card.id !== state.drawnCardId) return false;
  return canPlayOn(card, topCard(state), state.activeColor);
}

function topCard(state: GameState): Card {
  return state.discardPile.at(-1)!;
}

function isCatchable(player: Player): boolean {
  return player.hand.length === 1 && !player.ready;
}

/** Kartu baru masuk di akhir tangan. Memberi lebih sedikit kalau kartu benar-benar habis. */
function giveCards(state: GameState, playerIndex: number, count: number): GameState {
  let drawPile = [...state.drawPile];
  let { discardPile, random } = state;
  const received: Card[] = [];

  while (received.length < count) {
    if (drawPile.length === 0) {
      if (discardPile.length <= 1) break;
      const reshuffled = shuffle(discardPile.slice(0, -1), random);
      drawPile = reshuffled.items;
      random = reshuffled.state;
      discardPile = discardPile.slice(-1);
    }
    received.push(drawPile.pop()!);
  }
  if (received.length === 0) return state;

  const player = state.players[playerIndex]!;
  const players = state.players.with(playerIndex, { ...player, hand: [...player.hand, ...received], ready: false });
  return { ...state, players, drawPile, discardPile, random };
}

function seatAfter(state: GameState, steps: number): number {
  const count = state.players.length;
  return (state.turn + state.direction * steps + count) % count;
}

function advanceTurn(state: GameState, steps = 1): GameState {
  return { ...state, turn: seatAfter(state, steps), turnNumber: state.turnNumber + 1, drawnCardId: null };
}

function ok(state: GameState): ActionResult {
  return { ok: true, state };
}

function fail(error: RuleError): ActionResult {
  return { ok: false, error };
}
