import { canJumpIn, cardPoints, isWild, type Card, type Color } from './cards.ts';
import { legalActions, type Action, type GameState, type Player } from './game.ts';

/** Pikiran bot. Hanya memakai yang boleh dilihat pemain itu: tangannya, tumpukan buang, dan jumlah kartu lawan. */

export const BOT_LEVELS = ['easy', 'normal', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

type PlayAction = Extract<Action, { type: 'play' }>;

/** Lawan dengan kartu segini dianggap hampir menang. */
const DANGER_CARDS = 2;

/**
 * Langkah bot di gilirannya sendiri. null kalau bukan gilirannya.
 * `roll` (0 sampai 1) hanya dipakai bot mudah, supaya langkahnya tidak selalu sama.
 */
export function botTurn(state: GameState, playerId: string, level: BotLevel, roll: number): Action | null {
  const player = state.players[state.turn];
  if (state.winnerId !== null || player?.id !== playerId) return null;
  const actions = legalActions(state, playerId);
  const plays = actions.filter((action) => action.type === 'play');
  if (plays.length === 0) return actions.find((action) => action.type === 'draw' || action.type === 'pass') ?? null;
  if (level === 'easy') return plays[Math.floor(roll * plays.length)]!;

  const score = level === 'hard' ? hardScore : normalScore;
  const ranked = plays.map((action) => ({ action, value: score(state, player, action) }));
  return ranked.reduce((best, option) => (option.value > best.value ? option : best)).action;
}

/** Kartu yang bisa dipakai menyela di luar giliran. */
export function botJumpIn(state: GameState, playerId: string): Action | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.winnerId !== null || state.players[state.turn] === player) return null;
  const card = player.hand.find((candidate) => canJumpIn(candidate, state.discardPile.at(-1)!));
  return card ? { type: 'play', playerId, cardId: card.id } : null;
}

/** Simpan kartu pilih warna, dan pilih warna yang paling banyak dipegang. */
function normalScore(state: GameState, player: Player, { cardId, color }: PlayAction): number {
  const card = player.hand.find((candidate) => candidate.id === cardId)!;
  const rest = player.hand.filter((candidate) => candidate !== card);
  const threatened = nextPlayer(state).hand.length <= DANGER_CARDS;
  if (isWild(card)) return (card.kind === 'wild4' && threatened ? 40 : -40) + countColor(rest, color!);
  return countColor(rest, card.color) + (threatened && card.kind !== 'number' ? 30 : 0);
}

/**
 * Selain itu: hitung warna yang sudah banyak keluar, simpan jalan untuk giliran berikutnya, dan serang yang hampir menang.
 * Bobotnya hasil mencoba ribuan game melawan bot biasa. Selisihnya tetap kecil, karena game ini banyak untung-untungan.
 */
function hardScore(state: GameState, player: Player, { cardId, color }: PlayAction): number {
  const card = player.hand.find((candidate) => candidate.id === cardId)!;
  const rest = player.hand.filter((candidate) => candidate !== card);
  if (rest.length === 0) return Infinity;
  const after = isWild(card) ? color! : card.color;

  // Peluang bisa jalan lagi di giliran berikutnya, dan warna yang sudah banyak keluar lebih jarang dipegang lawan.
  const follow = rest.filter((other) => isWild(other) || other.color === after || sameSymbol(other, card)).length;
  const value = (follow / rest.length) * 19 + countColor(rest, after) * 1.4 + countColor(state.discardPile, after) * 1.9;

  if (isWild(card)) {
    // Kartu pilih warna disimpan, kecuali sudah ada yang hampir menang.
    const fewest = Math.min(...state.players.filter((other) => other !== player).map((other) => other.hand.length));
    return value - (fewest <= DANGER_CARDS ? 7 : 32);
  }
  if (card.kind === 'number') return value + cardPoints(card) * 0.15;
  const attack = nextPlayer(state).hand.length <= DANGER_CARDS ? (card.kind === 'draw2' ? 26 : 6) : 0;
  // Berdua, kartu aksi berarti jalan sekali lagi.
  return value + attack + (state.players.length === 2 ? 5 : 2);
}

function nextPlayer(state: GameState): Player {
  const count = state.players.length;
  return state.players[(state.turn + state.direction + count) % count]!;
}

function countColor(cards: readonly Card[], color: Color): number {
  return cards.filter((card) => !isWild(card) && card.color === color).length;
}

function sameSymbol(a: Card, b: Card): boolean {
  if (a.kind === 'number' && b.kind === 'number') return a.value === b.value;
  return a.kind === b.kind;
}
