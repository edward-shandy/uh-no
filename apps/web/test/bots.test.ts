import { standings, type BotLevel, type Card, type RandomState } from '@uh-no/rules';
import { describe, expect, test } from 'vitest';
import { EMOTE_GAP_MS, FINAL_DELAY_MS, MAX_BOTS, TURN_MS, parseClientMessage } from '../src/shared/protocol.ts';
import {
  addPlayer, createRoom, emoteError, findByToken, nextDeadline, pause, playAction, resume, seesSameTable, setAuto, setBots,
  startRound, tick, viewFor,
  type Room, type RoomResult,
} from '../src/room/room.ts';

const NOW = 1_000_000;
const HOST = 'id-1';
let counter = 0;
const newSeed = (): RandomState => [++counter, 2, 3, 4];

function unwrap(result: RoomResult): Room {
  if (!result.ok) throw new Error(result.error);
  return result.room;
}
const errorOf = (result: RoomResult) => (result.ok ? null : result.error);
const peopleIds = (count: number) => new Set(Array.from({ length: count }, (_, i) => `id-${i + 1}`));

function roomWith(people: number, bots: number, level: BotLevel = 'normal', timed = true): Room {
  let room = createRoom('ABCD', timed);
  for (const id of peopleIds(people)) room = unwrap(addPlayer(room, { id, token: `token-${id}`, name: id }, peopleIds(people)));
  return unwrap(setBots(room, HOST, bots, level, peopleIds(people)));
}
const start = (room: Room, people: number) => unwrap(startRound(room, HOST, peopleIds(people), newSeed, NOW));
const gameOf = (room: Room) => room.tables[0]!.game;
const seatIds = (room: Room) => gameOf(room).players.map(({ id }) => id);

/** Biarkan waktu berjalan sampai `until` terpenuhi. */
function run(room: Room, connected: Set<string>, until: (room: Room) => boolean, maxSteps = 20_000): { room: Room; now: number } {
  let now = NOW;
  for (let step = 0; !until(room); step++) {
    if (step > maxSteps) throw new Error('Tidak pernah selesai');
    now = nextDeadline(room)!;
    if (now === null) throw new Error('Tidak ada yang dijadwalkan');
    const next = tick(room, now, newSeed, connected);
    expect(next).not.toBe(room);
    room = next;
  }
  return { room, now };
}

/** Tangan dan giliran diatur, sisanya tetap. */
function rig(room: Room, turn: number, hands: Record<string, Card[]>, top?: Card): Room {
  const table = room.tables[0]!;
  const players = table.game.players.map((player) => ({ ...player, hand: hands[player.id] ?? player.hand }));
  const game = { ...table.game, turn, players, ...(top && 'color' in top && { discardPile: [top], activeColor: top.color }) };
  // Mematikan lalu menyalakan main otomatis tidak perlu; cukup susun ulang rencananya lewat jeda.
  return { ...room, tables: [{ ...table, game, plans: [] }] };
}
/** Paksa rencana disusun ulang setelah `rig`. */
const replanned = (room: Room) => setAuto(setAuto(room, HOST, true, NOW), HOST, false, NOW);
const red = (id: number, value: number): Card => ({ id, kind: 'number', color: 'red', value });

describe('bot di room', () => {
  test('hanya host, hanya di antara ronde, dan skor bot bertahan', () => {
    const room = roomWith(2, 3);
    expect(room.players.map((player) => player.bot)).toEqual([null, null, 'normal', 'normal', 'normal']);
    expect(errorOf(setBots(room, 'id-2', 1, 'easy', peopleIds(2)))).toBe('not-host');
    expect(errorOf(setBots(start(room, 2), HOST, 1, 'easy', peopleIds(2)))).toBe('round-in-progress');
    const scored = { ...room, players: room.players.map((player) => ({ ...player, score: 40 })) };
    const fewer = unwrap(setBots(scored, HOST, 1, 'hard', peopleIds(2)));
    expect(fewer.players.map(({ bot, score }) => [bot, score])).toEqual([[null, 40], [null, 40], ['hard', 40]]);
  });

  test('sendirian pun bisa mulai kalau ada bot', () => {
    expect(errorOf(startRound(roomWith(1, 0), HOST, peopleIds(1), newSeed, NOW))).toBe('not-enough-players');
    expect(seatIds(start(roomWith(1, 9), 1))).toHaveLength(10);
  });

  test('bot mengisi sampai 10 kursi, dan tidak ikut turnamen', () => {
    expect(seatIds(start(roomWith(8, 9), 8)).filter((id) => id.startsWith('bot'))).toHaveLength(2);
    const tournament = start(roomWith(11, 9), 11);
    expect(tournament.stage).toBe('heats');
    expect(tournament.tables.flatMap((table) => table.game.players).every(({ id }) => id.startsWith('id-'))).toBe(true);
  });

  test('bot tidak menghabiskan tempat di room dan tidak bisa jadi host atau dimasuki lewat token', () => {
    const room = roomWith(19, 9);
    const joined = unwrap(addPlayer(room, { id: 'baru', token: 'baru', name: 'Baru' }, peopleIds(19)));
    expect(joined.players.filter((player) => player.bot === null)).toHaveLength(20);
    expect(viewFor(room, HOST, new Set(), NOW).hostId).toBeNull();
    for (const token of ['', 'null', undefined]) expect(findByToken(room, token)).toBeUndefined();
  });

  test('bot jalan sendiri setelah jeda yang wajar', () => {
    const room = start(roomWith(1, 2), 1);
    const after = unwrap(playAction(rig(room, 0, {}), HOST, { type: 'draw' }, NOW));
    const moved = gameOf(after).turn === 0 ? unwrap(playAction(after, HOST, { type: 'pass' }, NOW)) : after;
    const wait = nextDeadline(moved)! - NOW;
    expect(wait).toBeGreaterThanOrEqual(500);
    expect(wait).toBeLessThan(3000);
    expect(tick(moved, NOW + wait - 1, newSeed, peopleIds(1))).toBe(moved);
    expect(tick(moved, NOW + wait, newSeed, peopleIds(1)).tables[0]!.event.playerId).toBe('bot-1');
  });

  test.each(['easy', 'normal', 'hard'] as const)('100 ronde pemain otomatis lawan bot %s tamat', (level) => {
    for (let i = 0; i < 100; i++) {
      const people = 1 + (i % 3);
      const room = [...peopleIds(people)].reduce((current, id) => setAuto(current, id, true, NOW), start(roomWith(people, 1 + (i % 7), level), people));
      const { room: over } = run(room, peopleIds(people), (current) => gameOf(current).winnerId !== null);
      expect(over.tables[0]!.plans).toEqual([]);
      expect(nextDeadline(over)).toBeNull();
      expect(over.players.find(({ id }) => id === gameOf(over).winnerId)!.score).toBeGreaterThan(0);
    }
  });

  test('bot menangkap yang lupa "Uh No!", tapi pemain sempat menekannya dulu', () => {
    const room = start(roomWith(1, 1, 'hard'), 1);
    const played = unwrap(playAction(rig(room, 0, { [HOST]: [red(901, 1), red(902, 2)] }, red(900, 5)), HOST, { type: 'play', cardId: 901 }, NOW));
    const caught = played.tables[0]!.plans.find((plan) => plan.kind === 'catch')!;
    expect(caught.at - NOW).toBeGreaterThanOrEqual(2000);
    const safe = unwrap(playAction(played, HOST, { type: 'ready' }, NOW + 1000));
    expect(safe.tables[0]!.plans.some((plan) => plan.kind === 'catch')).toBe(false);

    // Kejadian lain tidak mengulang hitungan dari awal.
    const { room: after, now } = run(played, peopleIds(1), (current) => current.tables[0]!.event.kind === 'catch' || gameOf(current).winnerId !== null);
    if (gameOf(after).winnerId === null) expect(now).toBe(caught.at);
  });

  test('bot normal ikut rebutan, bot mudah tidak', () => {
    const plansFor = (level: BotLevel) => {
      const room = start(roomWith(1, 1, level), 1);
      return replanned(rig(room, 0, { 'bot-1': [red(901, 5), red(902, 1)] }, red(900, 5))).tables[0]!.plans;
    };
    expect(plansFor('normal').map((plan) => plan.kind)).toEqual(['jumpIn']);
    expect(plansFor('easy')).toEqual([]);
  });

  test('main lawan bot tanpa batas waktu: hanya bot yang dijadwalkan', () => {
    const room = start(roomWith(1, 3, 'normal', false), 1);
    expect(viewFor(room, HOST, peopleIds(1), NOW).game!.turnMsLeft).toBeNull();
    expect(room.tables[0]!.turnEndsAt).toBeNull();
    const paused = pause(room, NOW + 100);
    const back = resume(paused, NOW + 50_100);
    expect(back.tables[0]!.turnEndsAt).toBeNull();
    expect(back.tables[0]!.plans).toEqual(room.tables[0]!.plans.map((plan) => ({ ...plan, at: plan.at + 50_000 })));
  });
});

describe('main otomatis', () => {
  const late = NOW + TURN_MS;

  test('yang terputus dimainkan otomatis setelah satu giliran terlewat', () => {
    const room = start(roomWith(3, 0), 3);
    const first = seatIds(room)[0]!;
    const connected = peopleIds(3);
    connected.delete(first);
    const after = tick(room, late, newSeed, connected);
    expect(after.players.find(({ id }) => id === first)).toMatchObject({ auto: true });
    expect(viewFor(after, HOST, connected, late).players.find(({ id }) => id === first)).toMatchObject({ auto: true, connected: false });
  });

  test('yang masih tersambung baru setelah dua kali terlewat, dan bertindak sendiri menghapusnya', () => {
    const room = start(roomWith(2, 0), 2);
    const [first, second] = seatIds(room) as [string, string];
    const missed = tick(room, late, newSeed, peopleIds(2));
    expect(missed.players.find(({ id }) => id === first)).toMatchObject({ auto: false, missed: 1 });
    let current = unwrap(playAction(missed, second, { type: 'draw' }, late));
    if (gameOf(current).turn === 1) current = unwrap(playAction(current, second, { type: 'pass' }, late));
    const again = tick(current, late + TURN_MS, newSeed, peopleIds(2));
    expect(again.players.find(({ id }) => id === first)).toMatchObject({ auto: true });

    current = again;
    while (gameOf(current).turn === 1) current = unwrap(playAction(current, second, { type: gameOf(current).drawnCardId === null ? 'draw' : 'pass' }, late + TURN_MS));
    expect(current.tables[0]!.plans.some((plan) => plan.playerId === first)).toBe(true);
    const back = unwrap(playAction(current, first, { type: 'draw' }, late + TURN_MS));
    expect(back.players.find(({ id }) => id === first)).toMatchObject({ auto: false, missed: 0 });
    expect(back.tables[0]!.plans).toEqual([]);
  });

  test('hanya jalan di gilirannya: tidak merebut dan tidak menangkap', () => {
    const room = setAuto(start(roomWith(2, 0), 2), 'id-2', true, NOW);
    const turn = seatIds(room).indexOf(HOST);
    const rigged = rig(room, turn, { [HOST]: [red(901, 1)], 'id-2': [red(902, 5), red(903, 5)] }, red(900, 5));
    expect(setAuto(setAuto(rigged, HOST, true, NOW), HOST, false, NOW).tables[0]!.plans).toEqual([]);
  });

  test('ronde baru mulai tanpa main otomatis', () => {
    const auto = setAuto(start(roomWith(1, 1), 1), HOST, true, NOW);
    const { room: over } = run(auto, peopleIds(1), (current) => gameOf(current).winnerId !== null);
    expect(start(over, 1).players.every((player) => !player.auto)).toBe(true);
  });

  test('turnamen dengan semua orang pergi di tengah tetap selesai sendiri selama ada satu yang menonton', () => {
    const room = start(roomWith(11, 0), 11);
    const { room: over, now } = run(room, new Set([HOST]), (current) => current.stage === 'final' && gameOf(current).winnerId !== null);
    expect(standings(gameOf(over))[0]!.id).toBe(gameOf(over).winnerId);
    expect(now - NOW).toBeLessThan(2 * 8 * 60_000 + FINAL_DELAY_MS + 1000);
  });
});

describe('reaksi', () => {
  test('hanya untuk yang duduk, dengan jeda', () => {
    const room = start(roomWith(2, 0), 2);
    const watched = unwrap(addPlayer(room, { id: 'penonton', token: 'x', name: 'P' }, peopleIds(2)));
    expect(emoteError(watched, HOST, undefined, NOW)).toBeNull();
    expect(emoteError(watched, HOST, NOW, NOW + EMOTE_GAP_MS - 1)).toBe('too-soon');
    expect(emoteError(watched, HOST, NOW, NOW + EMOTE_GAP_MS)).toBeNull();
    expect(emoteError(watched, 'penonton', undefined, NOW)).toBe('cannot-emote');
    expect(emoteError(roomWith(2, 0), HOST, undefined, NOW)).toBe('cannot-emote');
  });

  test('di babak pertama hanya sampai ke meja yang sama', () => {
    const room = start(roomWith(12, 0), 12);
    const [first, second] = room.tables.map((table) => table.game.players.map(({ id }) => id)) as [string[], string[]];
    expect(seesSameTable(room, first[0]!, first[1]!)).toBe(true);
    expect(seesSameTable(room, first[0]!, second[0]!)).toBe(false);
  });
});

describe('pesan baru', () => {
  const parse = (value: unknown) => parseClientMessage(JSON.stringify(value));

  test('yang sah lolos, field asing dibuang', () => {
    expect(parse({ type: 'bots', count: MAX_BOTS, level: 'hard', x: 1 })).toEqual({ type: 'bots', count: MAX_BOTS, level: 'hard' });
    expect(parse({ type: 'auto', on: true })).toEqual({ type: 'auto', on: true });
    expect(parse({ type: 'rtc', to: 3, from: 9, data: { e: 1 } })).toEqual({ type: 'rtc', to: 3, data: { e: 1 } });
    expect(parse({ type: 'rtc', to: 3, data: { sdp: 'x'.repeat(5000) } })).not.toBeNull();
  });

  test.each([
    { type: 'bots', count: MAX_BOTS + 1, level: 'hard' }, { type: 'bots', count: 1.5, level: 'hard' }, { type: 'bots', count: -1, level: 'hard' },
    { type: 'bots', count: 1, level: 'dewa' }, { type: 'emote', kind: 'x' }, { type: 'voice', on: 'ya' }, { type: 'rtc', to: '3', data: {} },
    { type: 'rtc', to: 3, data: 'x' }, { type: 'rtc', to: 3, data: { sdp: 'x'.repeat(20_000) } }, { type: 'auto', on: true, junk: 'x'.repeat(2000) },
  ])('menolak %j', (value) => {
    expect(parse(value)).toBeNull();
  });
});
