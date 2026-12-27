import { describe, expect, test } from 'vitest';
import type { GameView, RoomEvent, RoomView } from '../src/shared/protocol.ts';
import { soundCues } from '../src/client/sound/cues.ts';

const event = (seq: number, changes: Partial<RoomEvent>): RoomEvent => ({ seq, kind: 'draw', playerId: 'b', drew: [], ...changes });

function viewWith(changes: Partial<RoomView>, game: Partial<GameView> = {}): RoomView {
  return {
    code: 'ABCD', youId: 'a', hostId: 'a', players: [], championId: null, tournament: null, event: event(1, { kind: 'start' }),
    game: {
      seats: [], turnId: 'b', turnMsLeft: 1000, direction: 1, topCard: { id: 1, kind: 'number', color: 'red', value: 1 },
      activeColor: 'red', drawPileCount: 50, hand: [], options: { play: [], draw: false, pass: false, ready: false, catch: [] },
      result: null, ...game,
    },
    ...changes,
  };
}
const before = viewWith({});

describe('suara', () => {
  test('membuka halaman atau kiriman ulang tidak berbunyi', () => {
    expect(soundCues(null, before)).toEqual([]);
    expect(soundCues(before, viewWith({}))).toEqual([]);
  });

  test('ronde dimulai dari lobi', () => {
    expect(soundCues(viewWith({ game: null, event: null }), before)).toEqual(['start']);
  });

  test('giliranku berbunyi sekali saja', () => {
    const mine = viewWith({ event: event(2, {}) }, { turnId: 'a' });
    expect(soundCues(before, mine)).toEqual(['draw', 'turn']);
    expect(soundCues(mine, viewWith({ event: event(3, { playerId: 'a' }) }, { turnId: 'a' }))).toEqual(['draw']);
  });

  test('rebutan, dan kena kartu tambah', () => {
    expect(soundCues(before, viewWith({ event: event(2, { kind: 'play', jumpIn: true }) }))).toEqual(['jumpIn']);
    const hit = (playerId: string) => viewWith({ event: event(2, { kind: 'play', drew: [{ playerId, count: 2 }] }) });
    expect(soundCues(before, hit('a'))).toEqual(['play', 'penalty']);
    expect(soundCues(before, hit('c'))).toEqual(['play']);
  });

  test('menang, kalah, dan lolos di peringkat dua', () => {
    const over = (winnerId: string, tournament: RoomView['tournament'] = null) =>
      viewWith({ tournament }, { turnId: 'a', result: { winnerId, points: 10 } });
    expect(soundCues(before, over('a'))).toEqual(['win']);
    expect(soundCues(before, over('b'))).toEqual(['over']);
    expect(soundCues(over('b'), over('b'))).toEqual([]);

    const heats = (...ids: string[]): RoomView['tournament'] => ({
      stage: 'heats', yourTable: 0, roundMsLeft: 1, finalMsLeft: null,
      tables: [{ done: true, standings: ids.map((id) => ({ id, cardCount: 1 })) }],
    });
    expect(soundCues(before, over('b', heats('b', 'a', 'c')))).toEqual(['win']);
    expect(soundCues(before, over('b', heats('b', 'c', 'a')))).toEqual(['over']);
  });
});
