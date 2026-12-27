import type { GameState, RandomState } from '@uh-no/rules';
import { describe, expect, test } from 'vitest';
import { HECKLE_COOLDOWN_MS, HECKLE_GAP_MS, TURN_MS, parseClientMessage, type PlayerAction } from '../src/shared/protocol.ts';
import {
  addPlayer, createRoom, findByToken, heckleError, pause, playAction, resume, startRound, tick, viewFor,
  type Room, type RoomResult,
} from '../src/room/room.ts';

const SEED = (): RandomState => [1, 2, 3, 4];
const NOW = 1_000_000;
const NAMES = ['Ani', 'Budi', 'Cici', 'Dodi', 'Eka', 'Fani', 'Gita', 'Hadi', 'Intan', 'Joko',
  ...Array.from({ length: 10 }, (_, i) => `Tamu ${i + 11}`)];

function unwrap(result: RoomResult): Room {
  if (!result.ok) throw new Error(result.error);
  return result.room;
}
const errorOf = (result: RoomResult) => (result.ok ? null : result.error);
const identity = (name: string) => ({ id: `id-${name}`, token: `token-${name}`, name });
const ALL = new Set(NAMES.map((name) => `id-${name}`));
const ids = (...names: string[]) => new Set(names.map((name) => `id-${name}`));

function roomWith(count: number): { room: Room; everyone: Set<string> } {
  const names = NAMES.slice(0, count);
  const everyone = ids(...names);
  const room = names.reduce((current, name) => unwrap(addPlayer(current, identity(name), everyone)), createRoom('ABCD'));
  return { room, everyone };
}

function started(count: number) {
  const { room, everyone } = roomWith(count);
  return { room: unwrap(startRound(room, 'id-Ani', everyone, SEED, NOW)), everyone };
}

const gameOf = (room: Room) => room.tables[0]!.game;
const withGame = (room: Room, changes: Partial<GameState>): Room => {
  const table = room.tables[0]!;
  return { ...room, tables: [{ ...table, game: { ...table.game, ...changes } }] };
};

/** Pemain pertama tinggal punya satu kartu yang pasti bisa dibuang. */
function almostWon(room: Room): Room {
  const [first, ...rest] = gameOf(room).players;
  return withGame(room, { players: [{ ...first!, hand: [{ id: 999, kind: 'wild' }] }, ...rest] });
}
const winningPlay: PlayerAction = { type: 'play', cardId: 999, color: 'red' };

describe('masuk room', () => {
  test('nama kembar diberi nomor', () => {
    const room = [1, 2, 3].reduce(
      (current, n) => unwrap(addPlayer(current, { id: `${n}`, token: `${n}`, name: n === 2 ? 'ani' : 'Ani' }, new Set())),
      createRoom('ABCD'),
    );
    expect(room.players.map((player) => player.name)).toEqual(['Ani', 'ani 2', 'Ani 3']);
  });

  test('orang ke-21 ditolak, kecuali ada yang sudah pergi', () => {
    const { room, everyone } = roomWith(20);
    expect(errorOf(addPlayer(room, identity('Kiki'), everyone))).toBe('room-full');
    everyone.delete('id-Cici');
    const names = unwrap(addPlayer(room, identity('Kiki'), everyone)).players.map((player) => player.name);
    expect(names).toHaveLength(20);
    expect(names).not.toContain('Cici');
  });

  test('kursi pemain yang terputus di tengah ronde tidak bisa direbut', () => {
    const { room, everyone } = started(20);
    everyone.delete('id-Cici');
    expect(errorOf(addPlayer(room, identity('Kiki'), everyone))).toBe('room-full');
  });

  test('token mengembalikan pemain yang sama', () => {
    const { room } = roomWith(3);
    expect(findByToken(room, 'token-Budi')?.name).toBe('Budi');
    expect(findByToken(room, 'ngawur')).toBeUndefined();
    expect(findByToken(room, undefined)).toBeUndefined();
  });
});

describe('ronde', () => {
  test('hanya host yang bisa mulai, minimal 2 orang, tidak bisa dobel', () => {
    const { room, everyone } = roomWith(3);
    expect(errorOf(startRound(room, 'id-Budi', everyone, SEED, NOW))).toBe('not-host');
    expect(errorOf(startRound(room, 'id-Ani', ids('Ani'), SEED, NOW))).toBe('not-enough-players');
    const running = unwrap(startRound(room, 'id-Ani', everyone, SEED, NOW));
    expect(errorOf(startRound(running, 'id-Ani', everyone, SEED, NOW))).toBe('round-in-progress');
  });

  test('host pindah kalau ia pergi, dan yang terputus tidak ikut ronde baru', () => {
    const { room } = roomWith(3);
    const present = ids('Budi', 'Cici');
    expect(viewFor(room, 'id-Budi', present, NOW).hostId).toBe('id-Budi');
    const game = gameOf(unwrap(startRound(room, 'id-Budi', present, SEED, NOW)));
    expect(game.players.map((player) => player.id)).toEqual(['id-Budi', 'id-Cici']);
  });

  test('pemenang mendapat poin dan pemain pertama bergeser di ronde berikutnya', () => {
    const { room, everyone } = started(3);
    const won = unwrap(playAction(almostWon(room), 'id-Ani', winningPlay, NOW));
    const view = viewFor(won, 'id-Budi', everyone, NOW);
    expect(view.game!.result!.winnerId).toBe('id-Ani');
    expect(view.game!.result!.points).toBeGreaterThan(0);
    expect(won.players.map((player) => player.score)).toEqual([view.game!.result!.points, 0, 0]);
    expect(errorOf(playAction(won, 'id-Budi', { type: 'draw' }, NOW))).toBe('game-over');

    const next = unwrap(startRound(won, 'id-Ani', everyone, SEED, NOW));
    expect(gameOf(next).players.map((player) => player.id)).toEqual(['id-Budi', 'id-Cici', 'id-Ani']);
    expect(next.players[0]!.score).toBe(view.game!.result!.points);
  });

  test('sampai 500 jadi juara, ronde berikutnya skor mulai dari nol', () => {
    const { room, everyone } = started(3);
    const close = { ...room, players: room.players.map((player) => ({ ...player, score: 499 })) };
    const won = unwrap(playAction(almostWon(close), 'id-Ani', winningPlay, NOW));
    expect(viewFor(won, 'id-Budi', everyone, NOW).championId).toBe('id-Ani');
    const next = unwrap(startRound(won, 'id-Ani', everyone, SEED, NOW));
    expect(next.players.map((player) => player.score)).toEqual([0, 0, 0]);
  });

  test('yang masuk di tengah ronde hanya menonton', () => {
    const { room, everyone } = started(2);
    const joined = unwrap(addPlayer(room, identity('Cici'), everyone));
    const view = viewFor(joined, 'id-Cici', everyone, NOW);
    expect(view.game!.hand).toEqual([]);
    expect(view.game!.options).toEqual({ play: [], draw: false, pass: false, ready: false, catch: [] });
    expect(errorOf(playAction(joined, 'id-Cici', { type: 'draw' }, NOW))).toBe('unknown-player');
  });
});

describe('timer giliran', () => {
  const LATE = NOW + TURN_MS;

  test('waktu habis: ambil 1, giliran pindah, dan pemain berikutnya dapat waktu penuh', () => {
    const { room, everyone } = started(3);
    expect(viewFor(room, 'id-Budi', everyone, NOW + 5000).game!.turnMsLeft).toBe(TURN_MS - 5000);
    expect(tick(room, LATE - 1, SEED, ALL)).toBe(room);

    const expired = tick(room, LATE, SEED, ALL);
    const view = viewFor(expired, 'id-Budi', everyone, LATE);
    expect(view.game!.turnId).toBe('id-Budi');
    expect(view.game!.turnMsLeft).toBe(TURN_MS);
    expect(view.event).toEqual({ seq: 2, kind: 'timeout', playerId: 'id-Ani', drew: [{ playerId: 'id-Ani', count: 1 }] });
  });

  test('mengambil kartu yang cocok tidak menambah waktu', () => {
    const { room } = started(3);
    const rigged = withGame(room, { drawPile: [...gameOf(room).drawPile, { id: 999, kind: 'wild' }] });
    const drew = unwrap(playAction(rigged, 'id-Ani', { type: 'draw' }, NOW + 9000));
    expect(gameOf(drew).turn).toBe(0);
    expect(drew.tables[0]!.turnEndsAt).toBe(LATE);
    expect(tick(drew, LATE, SEED, ALL).tables[0]!.event).toEqual({ seq: 3, kind: 'timeout', playerId: 'id-Ani', drew: [] });
  });

  test('berhenti saat ronde selesai', () => {
    const won = unwrap(playAction(almostWon(started(3).room), 'id-Ani', winningPlay, NOW));
    expect(won.tables[0]!.turnEndsAt).toBeNull();
    expect(tick(won, LATE, SEED, ALL)).toBe(won);
    expect(resume(won, LATE)).toBe(won);
  });

  test('dijeda saat semua pergi, lalu lanjut dengan waktu penuh', () => {
    const { room } = started(3);
    const paused = pause(room, NOW);
    expect(tick(paused, LATE * 2, SEED, ALL)).toBe(paused);
    const resumed = resume(paused, LATE * 2);
    expect(resumed.tables[0]!.turnEndsAt).toBe(LATE * 2 + TURN_MS);
    expect(gameOf(resumed)).toBe(gameOf(room));
    expect(resume(room, LATE)).toBe(room);
  });

  test('rebutan memulai waktu baru dan ditandai di kejadian', () => {
    const { room } = started(3);
    const game = gameOf(room);
    const same = { ...game.discardPile.at(-1)!, id: 999 };
    const players = game.players.with(1, { ...game.players[1]!, hand: [same, ...game.players[1]!.hand] });
    const after = unwrap(playAction(withGame(room, { players }), 'id-Budi', { type: 'play', cardId: 999 }, NOW + 7000));
    expect(after.tables[0]!.event).toEqual({ seq: 2, kind: 'play', playerId: 'id-Budi', jumpIn: true, card: same, drew: [] });
    expect(after.tables[0]!.turnEndsAt).toBe(NOW + 7000 + TURN_MS);
  });
});

describe('gangguan penonton', () => {
  const none = new Map<string, number>();

  test('hanya penonton, dan hanya saat meja sedang main', () => {
    const { room, everyone } = started(2);
    const watched = unwrap(addPlayer(room, identity('Cici'), everyone));
    expect(heckleError(watched, 'id-Cici', none, NOW)).toBeNull();
    expect(heckleError(watched, 'id-Ani', none, NOW)).toBe('cannot-heckle');
    expect(heckleError(roomWith(3).room, 'id-Ani', none, NOW)).toBe('cannot-heckle');
    const over = unwrap(playAction(almostWon(watched), 'id-Ani', winningPlay, NOW));
    expect(heckleError(over, 'id-Cici', none, NOW)).toBe('cannot-heckle');
  });

  test('ada jeda untuk diri sendiri dan jeda bersama', () => {
    const { room } = started(2);
    const at = (playerId: string, later: number) => heckleError(room, playerId, new Map([['id-Cici', NOW]]), NOW + later);
    expect(at('id-Cici', HECKLE_COOLDOWN_MS - 1)).toBe('too-soon');
    expect(at('id-Cici', HECKLE_COOLDOWN_MS)).toBeNull();
    expect(at('id-Dodi', HECKLE_GAP_MS - 1)).toBe('too-soon');
    expect(at('id-Dodi', HECKLE_GAP_MS)).toBeNull();
  });
});

describe('anti-intip', () => {
  test('tiap pemain hanya menerima kartunya sendiri dan kartu teratas', () => {
    const { room, everyone } = started(10);
    for (const { id } of room.players) {
      const view = viewFor(room, id, everyone, NOW);
      const own = gameOf(room).players.find((player) => player.id === id)!.hand;
      expect(view.game!.hand).toEqual(own);

      const json = JSON.stringify(view);
      expect(json.match(/"kind":"(number|skip|reverse|draw2|wild|wild4)"/g)).toHaveLength(own.length + 1);
      for (const secret of ['token', 'drawPile"', 'discardPile', 'random', 'drawnCardId']) expect(json).not.toContain(secret);
    }
  });

  test('kartu yang diambil lawan tidak disebut, hanya jumlahnya', () => {
    const { room, everyone } = started(3);
    const after = unwrap(playAction(room, 'id-Ani', { type: 'draw' }, NOW));
    expect(viewFor(after, 'id-Budi', everyone, NOW).event).toEqual({
      seq: 2, kind: 'draw', playerId: 'id-Ani', drew: [{ playerId: 'id-Ani', count: 1 }],
    });
  });
});

describe('pesan dari client', () => {
  const parse = (value: unknown) => parseClientMessage(JSON.stringify(value));

  test('playerId dan field asing dibuang', () => {
    expect(parse({ type: 'action', playerId: 'x', action: { type: 'draw', playerId: 'x', hack: 1 } })).toEqual({
      type: 'action', action: { type: 'draw' },
    });
    expect(parse({ type: 'action', action: { type: 'play', cardId: 3, color: 'purple' } })).toEqual({
      type: 'action', action: { type: 'play', cardId: 3 },
    });
  });

  test('nama dirapikan dan dipotong', () => {
    expect(parse({ type: 'join', name: '  Ani\n\u200b  Budi  ' })).toEqual({ type: 'join', name: 'Ani Budi' });
    expect(parse({ type: 'join', name: 'x'.repeat(50) })).toEqual({ type: 'join', name: 'x'.repeat(16) });
  });

  test.each([
    ['nama kosong', { type: 'join', name: '   ' }], ['jenis asing', { type: 'win' }], ['aksi asing', { type: 'action', action: { type: 'timeout' } }],
    ['gangguan asing', { type: 'heckle', kind: 'bom' }], ['tanpa aksi', { type: 'action' }], ['cardId bukan angka', { type: 'action', action: { type: 'play', cardId: '1' } }],
    ['null', null], ['terlalu panjang', { type: 'join', name: 'x'.repeat(2000) }],
  ])('menolak %s', (_name, value) => {
    expect(parse(value)).toBeNull();
  });

  test('menolak yang bukan JSON', () => {
    expect(parseClientMessage('{')).toBeNull();
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull();
  });
});
