import { ADVANCE_PER_TABLE, legalActions, standings, type Action, type RandomState } from '@uh-no/rules';
import { describe, expect, test } from 'vitest';
import { FINAL_DELAY_MS, ROUND_MS, TURN_MS, type PlayerAction } from '../src/shared/protocol.ts';
import {
  addPlayer, createRoom, heckleError, isConcerned, nextDeadline, pause, playAction, resume, startRound, tick, viewFor,
  type Room, type RoomResult,
} from '../src/room/room.ts';

const NOW = 1_000_000;
const HOST = 'id-1';
const ALL = new Set(Array.from({ length: 20 }, (_, i) => `id-${i + 1}`));

/** Acak tapi bisa diulang, supaya kegagalan simulasi bisa dicari penyebabnya. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => (state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32;
}
function seedsFrom(random: () => number) {
  const part = () => Math.floor(random() * 2 ** 32);
  return (): RandomState => [part(), part(), part(), part()];
}
const newSeed = seedsFrom(randomFrom(1));

function unwrap(result: RoomResult): Room {
  if (!result.ok) throw new Error(result.error);
  return result.room;
}
const errorOf = (result: RoomResult) => (result.ok ? null : result.error);

function roomWith(count: number): { room: Room; everyone: Set<string> } {
  const names = Array.from({ length: count }, (_, i) => `${i + 1}`);
  const everyone = new Set(names.map((name) => `id-${name}`));
  const join = (room: Room, name: string) =>
    unwrap(addPlayer(room, { id: `id-${name}`, token: `token-${name}`, name }, everyone));
  return { room: names.reduce(join, createRoom('ABCD')), everyone };
}

function started(count: number, seed = newSeed) {
  const { room, everyone } = roomWith(count);
  return { room: unwrap(startRound(room, HOST, everyone, seed, NOW)), everyone };
}

const idsAt = (room: Room, table: number) => room.tables[table]!.game.players.map((player) => player.id);
const isRunning = (room: Room, table: number) => room.tables[table]!.game.winnerId === null;

/** Pemain pertama di meja itu langsung menghabiskan kartunya. */
function finishTable(room: Room, index: number, now = NOW): Room {
  const table = room.tables[index]!;
  const [first, ...rest] = table.game.players;
  const players = [{ ...first!, hand: [{ id: 999, kind: 'wild' as const }] }, ...rest];
  const rigged = { ...room, tables: room.tables.with(index, { ...table, game: { ...table.game, turn: 0, players } }) };
  return unwrap(playAction(rigged, first!.id, { type: 'play', cardId: 999, color: 'red' }, now));
}
const finishHeats = (room: Room) => room.tables.reduce((current, _, i) => finishTable(current, i), room);

describe('mulai', () => {
  test('10 orang tetap satu meja, 11 orang jadi turnamen', () => {
    const { room: single, everyone } = started(10);
    expect(single.stage).toBe('single');
    expect(single.tables).toHaveLength(1);
    expect(viewFor(single, HOST, everyone, NOW).tournament).toBeNull();

    const { room } = started(11);
    expect(room.stage).toBe('heats');
    expect(room.tables.map((table) => table.game.players.length)).toEqual([4, 4, 3]);
  });

  test('yang dihitung hanya yang tersambung', () => {
    const { room, everyone } = roomWith(12);
    everyone.delete('id-11');
    everyone.delete('id-12');
    expect(unwrap(startRound(room, HOST, everyone, newSeed, NOW)).stage).toBe('single');
  });

  test('tidak bisa ditimpa ronde baru, juga saat menunggu final', () => {
    const { room, everyone } = started(11);
    expect(errorOf(startRound(room, HOST, everyone, newSeed, NOW))).toBe('round-in-progress');
    expect(errorOf(startRound(finishHeats(room), HOST, everyone, newSeed, NOW))).toBe('round-in-progress');
  });
});

describe('babak pertama', () => {
  test('meja jalan sendiri-sendiri', () => {
    const { room } = started(20);
    const [mover] = idsAt(room, 2);
    const after = unwrap(playAction(room, mover!, { type: 'draw' }, NOW + 5000));
    expect(after.tables.map((table, i) => table === room.tables[i])).toEqual([true, true, false, true]);

    // Gilirannya habis di semua meja lain, tanpa menunggu meja 3.
    const later = tick(after, NOW + TURN_MS, newSeed, ALL);
    for (const i of [0, 1, 3]) expect(later.tables[i]!.event.kind).toBe('timeout');
  });

  test('tiap meja memakai kocokan berbeda', () => {
    const { room } = started(20);
    const decks = room.tables.map((table) => table.game.drawPile.map((card) => card.id).join());
    expect(new Set(decks).size).toBe(4);
  });

  test('yang masih main hanya dikabari soal mejanya sendiri', () => {
    const { room } = started(15);
    const after = unwrap(playAction(room, idsAt(room, 0)[0]!, { type: 'draw' }, NOW));
    for (const id of idsAt(room, 0)) expect(isConcerned(room, after, id)).toBe(true);
    for (const id of [...idsAt(room, 1), ...idsAt(room, 2)]) expect(isConcerned(room, after, id)).toBe(false);
    expect(isConcerned(room, after, 'penonton')).toBe(true);

    // Yang mejanya sudah selesai ikut memantau meja lain.
    const waiting = finishTable(room, 1);
    const next = unwrap(playAction(waiting, idsAt(room, 0)[0]!, { type: 'draw' }, NOW));
    for (const id of idsAt(room, 1)) expect(isConcerned(waiting, next, id)).toBe(true);
  });

  test('8 menit habis: kartu paling sedikit menang di semua meja yang belum selesai', () => {
    const { room, everyone } = started(20);
    const ended = tick(finishTable(room, 0), NOW + ROUND_MS, newSeed, ALL);
    expect(ended.tables.every((_, i) => !isRunning(ended, i))).toBe(true);
    for (const { game } of ended.tables) expect(game.winnerId).toBe(standings(game)[0]!.id);
    const { tournament } = viewFor(ended, HOST, everyone, NOW + ROUND_MS);
    expect(tournament).toMatchObject({ stage: 'heats', roundMsLeft: null, finalMsLeft: FINAL_DELAY_MS });
  });

  test('skor main satu meja tidak ikut berubah', () => {
    expect(finishHeats(started(12).room).players.every((player) => player.score === 0)).toBe(true);
  });
});

describe('final', () => {
  test('mulai sendiri setelah jeda, berisi dua teratas tiap meja', () => {
    const { room, everyone } = started(20);
    const done = finishHeats(room);
    expect(nextDeadline(done)).toBe(NOW + FINAL_DELAY_MS);
    expect(tick(done, NOW + FINAL_DELAY_MS - 1, newSeed, ALL)).toBe(done);

    const final = tick(done, NOW + FINAL_DELAY_MS, newSeed, ALL);
    expect(final.stage).toBe('final');
    expect(final.tables).toHaveLength(1);
    const expected = done.tables.flatMap((table) => standings(table.game).slice(0, ADVANCE_PER_TABLE).map(({ id }) => id));
    expect(idsAt(final, 0).toSorted()).toEqual(expected.toSorted());
    // Nomor kejadian terus naik, supaya layar tahu ini kejadian baru.
    expect(final.tables[0]!.event.seq).toBeGreaterThan(Math.max(...done.tables.map((table) => table.event.seq)));

    const out = [...everyone].find((id) => !expected.includes(id))!;
    const view = viewFor(final, out, everyone, NOW + FINAL_DELAY_MS);
    expect(view.game!.hand).toEqual([]);
    expect(view.tournament!.yourTable).toBeNull();
    expect(errorOf(playAction(final, out, { type: 'draw' }, NOW))).toBe('unknown-player');
    // Yang gugur boleh mengganggu, finalis tidak, dan selama babak pertama tidak ada meja yang ditonton.
    expect(heckleError(final, out, new Map(), NOW)).toBeNull();
    expect(heckleError(final, expected[0]!, new Map(), NOW)).toBe('cannot-heckle');
    expect(heckleError(finishTable(room, 0), idsAt(room, 0)[0]!, new Map(), NOW)).toBe('cannot-heckle');
  });

  test('selesai sekali main, lalu host bisa mulai lagi', () => {
    const { room, everyone } = started(11);
    const over = finishTable(tick(finishHeats(room), NOW + FINAL_DELAY_MS, newSeed, ALL), 0);
    expect(nextDeadline(over)).toBeNull();
    expect(viewFor(over, HOST, everyone, NOW).game!.result!.winnerId).toBe(idsAt(over, 0)[0]);
    expect(unwrap(startRound(over, HOST, everyone, newSeed, NOW)).stage).toBe('heats');
  });
});

describe('koneksi', () => {
  test('semua orang pergi: batas ronde ikut dijeda', () => {
    const { room } = started(11);
    const paused = pause(room, NOW + 60_000);
    expect(nextDeadline(paused)).toBeNull();
    expect(tick(paused, NOW + ROUND_MS * 5, newSeed, ALL)).toBe(paused);
    const back = resume(paused, NOW + ROUND_MS * 5);
    expect(back.roundEndsAt! - NOW - ROUND_MS * 5).toBe(ROUND_MS - 60_000);
    expect(back.tables.every((table) => table.turnEndsAt === NOW + ROUND_MS * 5 + TURN_MS)).toBe(true);
  });

  test('jeda sebelum final juga dijeda', () => {
    const done = finishHeats(started(11).room);
    const back = resume(pause(done, NOW + 5000), NOW + 90_000);
    expect(back.finalStartsAt).toBe(NOW + 90_000 + FINAL_DELAY_MS - 5000);
  });

  test('kursi peserta yang terputus tidak bisa direbut selama babak pertama', () => {
    const { room, everyone } = started(20);
    everyone.delete('id-7');
    const newcomer = { id: 'id-baru', token: 'token-baru', name: 'Baru' };
    expect(errorOf(addPlayer(room, newcomer, everyone))).toBe('room-full');
    expect(errorOf(addPlayer(finishHeats(room), newcomer, everyone))).toBe('room-full');
  });
});

describe('anti-intip', () => {
  test('pemain dan penonton tidak menerima kartu meja lain', () => {
    const { room, everyone } = started(20);
    const cards = /"kind":"(number|skip|reverse|draw2|wild|wild4)"/g;
    for (const id of everyone) {
      const json = JSON.stringify(viewFor(room, id, everyone, NOW));
      expect(json.match(cards)).toHaveLength(7 + 1);
      expect(json).not.toContain('token');
    }
    expect(JSON.stringify(viewFor(room, 'penonton', everyone, NOW))).not.toMatch(cards);
  });

  test('urutan meja yang masih main tidak membocorkan nilai kartu', () => {
    const { room, everyone } = started(20);
    const { tournament } = viewFor(room, HOST, everyone, NOW);
    // Semua masih 7 kartu, jadi urutannya harus tetap urutan duduk.
    tournament!.tables.forEach((table, i) => expect(table.standings.map(({ id }) => id)).toEqual(idsAt(room, i)));
  });
});

/** Mainkan satu turnamen sampai juara, dengan jam buatan. `thinkMs` lama membuat batas 8 menit tercapai. */
function simulate(count: number, seed: number, thinkMs: number, absent: number) {
  const random = randomFrom(seed);
  const deal = seedsFrom(random);
  let { room } = started(count, deal);
  const away = new Set(Array.from({ length: absent }, (_, i) => `id-${count - i}`));
  let now = NOW;
  const timedOut = { heats: 0, final: 0 };

  for (let step = 0; ; step++) {
    if (step > 50_000) throw new Error('Turnamen tidak pernah selesai');
    if (room.stage === 'final' && !isRunning(room, 0)) return { room, now, timedOut };
    now += thinkMs * random();
    // Pemain bertindak hanya sebelum waktunya habis; sisanya diurus tick.
    for (let deadline = nextDeadline(room); deadline !== null && deadline <= now; deadline = nextDeadline(room)) {
      const next = tick(room, deadline, deal, ALL);
      if (deadline === room.roundEndsAt && room.stage !== 'single') timedOut[room.stage]++;
      room = next;
    }
    const running = room.tables.filter((table) => table.game.winnerId === null);
    const table = running[Math.floor(random() * running.length)];
    if (!table) {
      now = nextDeadline(room) ?? now;
      continue;
    }
    const player = table.game.players[table.game.turn]!;
    if (away.has(player.id)) continue;
    const actions = legalActions(table.game, player.id);
    const plays = actions.filter((action) => action.type === 'play');
    const choices = plays.length > 0 ? plays : actions;
    const { playerId, ...action } = choices[Math.floor(random() * choices.length)] as Action;
    room = unwrap(playAction(room, playerId, action as PlayerAction, now));
  }
}

describe('simulasi', () => {
  test('200 turnamen 20 pemain tamat dengan satu juara', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { room } = simulate(20, seed, 500, 0);
      const { game } = room.tables[0]!;
      expect(game.players).toHaveLength(8);
      expect(game.players.map((player) => player.id)).toContain(game.winnerId);
    }
  });

  test.each([11, 12, 13, 14, 15, 16, 17, 18, 19])('%i pemain tamat', (count) => {
    for (let seed = 1; seed <= 30; seed++) {
      expect(simulate(count, seed, 500, 0).room.tables[0]!.game.players).toHaveLength(count <= 15 ? 6 : 8);
    }
  });

  test('pemain lambat dan yang kabur: tetap tamat dalam dua ronde × 8 menit', () => {
    let hits = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const { now, timedOut } = simulate(20, seed, 8000, 6);
      expect(now - NOW).toBeLessThanOrEqual(2 * ROUND_MS + FINAL_DELAY_MS + 8000);
      hits += timedOut.heats + timedOut.final;
    }
    expect(hits).toBeGreaterThan(0);
  });
});
