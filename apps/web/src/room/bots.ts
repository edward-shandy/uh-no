import {
  botJumpIn, botTurn, legalActions,
  type Action, type BotLevel, type GameState,
} from '@uh-no/rules';

/** Kapan dan apa yang dilakukan kursi yang tidak digerakkan orang: bot, dan pemain yang sedang "main otomatis". */

/** Sesuatu yang akan dilakukan kursi itu kalau waktunya tiba dan keadaannya belum berubah. */
export interface Plan {
  readonly playerId: string;
  readonly kind: 'turn' | 'jumpIn' | 'ready' | 'catch';
  /** Pembeda kesempatan baru dari kesempatan yang sama. Untuk `catch` isinya id sasarannya. */
  readonly about: string;
  readonly at: number;
}

export interface Driver {
  readonly level: BotLevel;
  /** Main otomatis hanya jalan di gilirannya dan menekan "Uh No!"; ia tidak ikut rebutan atau menangkap. */
  readonly onlyOwnTurn: boolean;
}

/** Jeda [tercepat, terlama] sebelum bertindak, supaya terlihat wajar dan pemain sempat bereaksi. null: tidak pernah. */
const DELAYS: Record<Plan['kind'], Record<BotLevel, readonly [number, number] | null>> = {
  turn: { easy: [1000, 1900], normal: [900, 1700], hard: [800, 1500] },
  jumpIn: { easy: null, normal: [1300, 3000], hard: [800, 1600] },
  // Selama belum menekan "Uh No!", bot bisa ditangkap. Bot mudah sering telat.
  ready: { easy: [2500, 7000], normal: [1200, 3500], hard: [700, 1600] },
  catch: { easy: [6000, 10_000], normal: [3500, 6000], hard: [2200, 3800] },
};

/** Rencana baru untuk keadaan sekarang. Kesempatan yang masih sama mempertahankan waktunya. */
export function planMoves(
  game: GameState,
  driverOf: (playerId: string) => Driver | null,
  previous: readonly Plan[],
  seq: number,
  now: number,
): Plan[] {
  if (game.winnerId !== null) return [];
  return game.players.flatMap(({ id }, seat) => {
    const driver = driverOf(id);
    if (!driver) return [];
    return opportunities(game, id, driver).flatMap(({ kind, about }, i) => {
      const same = previous.find((plan) => plan.playerId === id && plan.kind === kind && plan.about === about);
      if (same) return [same];
      const range = DELAYS[kind][driver.level];
      if (!range) return [];
      const at = now + range[0] + (range[1] - range[0]) * roll(seq, seat, i);
      return [{ playerId: id, kind, about, at: Math.round(at) }];
    });
  });
}

function opportunities(game: GameState, playerId: string, { onlyOwnTurn }: Driver): Pick<Plan, 'kind' | 'about'>[] {
  const actions = legalActions(game, playerId);
  const found: Pick<Plan, 'kind' | 'about'>[] = [];
  if (actions.some((action) => action.type === 'ready')) found.push({ kind: 'ready', about: '' });
  if (game.players[game.turn]!.id === playerId) {
    found.push({ kind: 'turn', about: `${game.turnNumber}/${game.drawnCardId}` });
  }
  if (onlyOwnTurn) return found;
  if (botJumpIn(game, playerId)) found.push({ kind: 'jumpIn', about: `${game.discardPile.at(-1)!.id}` });
  for (const action of actions) if (action.type === 'catch') found.push({ kind: 'catch', about: action.targetId });
  return found;
}

export function decide(game: GameState, { playerId, kind, about }: Plan, level: BotLevel, seq: number): Action | null {
  switch (kind) {
    case 'turn':
      return botTurn(game, playerId, level, roll(seq, game.turn, 9));
    case 'jumpIn':
      return botJumpIn(game, playerId);
    case 'ready':
      return { type: 'ready', playerId };
    case 'catch':
      return { type: 'catch', playerId, targetId: about };
  }
}

/** Angka 0–1 yang terlihat acak. Hanya untuk gaya bot; kocokan kartu tidak pernah memakainya. */
function roll(...parts: number[]): number {
  let hash = 0x9e3779b9;
  for (const part of parts) {
    hash = Math.imul(hash ^ part, 0x85ebca6b);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35);
    hash ^= hash >>> 16;
  }
  return (hash >>> 0) / 2 ** 32;
}
