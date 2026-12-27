import { describe, expect, test } from 'vitest';
import {
  applyAction, createDeck, createGame, legalActions, roundPoints, timeoutTurn,
  type Action, type Card, type Color, type GameState, type RandomState,
} from '../src/index.ts';

const SEED: RandomState = [1, 2, 3, 4];

let nextId = 1000;
const num = (color: Color, value: number): Card => ({ id: nextId++, kind: 'number', color, value });
const act = (kind: 'skip' | 'reverse' | 'draw2', color: Color): Card => ({ id: nextId++, kind, color });
const wild = (kind: 'wild' | 'wild4' = 'wild'): Card => ({ id: nextId++, kind });
const filler = () => [num('yellow', 1), num('yellow', 2), num('yellow', 3)];

/** Meja buatan: kartu teratas merah 5, giliran pemain a. */
function table(hands: Record<string, Card[]>, overrides: Partial<GameState> = {}): GameState {
  return deepFreeze({
    players: Object.entries(hands).map(([id, hand]) => ({ id, hand, ready: false })),
    turn: 0,
    turnNumber: 1,
    direction: 1,
    drawPile: Array.from({ length: 10 }, () => num('green', 9)),
    discardPile: [num('red', 5)],
    activeColor: 'red',
    drawnCardId: null,
    winnerId: null,
    random: SEED,
    ...overrides,
  });
}

/** Membekukan state sekaligus membuktikan applyAction tidak mengubah state lama. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((current, action) => {
    const result = applyAction(current, action);
    if (!result.ok) throw new Error(`${action.type} ditolak: ${result.error}`);
    return deepFreeze(result.state);
  }, state);
}

const play = (playerId: string, card: Card, color?: Color): Action =>
  ({ type: 'play', playerId, cardId: card.id, ...(color && { color }) });
const errorOf = (state: GameState, action: unknown) => {
  const result = applyAction(state, action as Action);
  return result.ok ? null : result.error;
};
const turnOf = (state: GameState) => state.players[state.turn]!.id;
const handSize = (state: GameState, id: string) => state.players.find((player) => player.id === id)!.hand.length;

describe('mulai game', () => {
  test('tiap pemain dapat 7 kartu dan tidak ada kartu hilang', () => {
    const state = createGame(['a', 'b', 'c', 'd'], SEED);
    expect(state.players.map((player) => player.hand.length)).toEqual([7, 7, 7, 7]);
    const all = [...state.players.flatMap((player) => player.hand), ...state.drawPile, ...state.discardPile];
    expect(all.map((card) => card.id).sort((x, y) => x - y)).toEqual(createDeck().map((card) => card.id));
  });

  test('10 pemain muat di satu meja', () => {
    const state = createGame([...'abcdefghij'], SEED);
    expect(state.players.every((player) => player.hand.length === 7)).toBe(true);
    expect(state.drawPile).toHaveLength(108 - 70 - 1);
  });

  test('kartu pembuka selalu angka', () => {
    for (let i = 0; i < 300; i++) {
      const state = createGame(['a', 'b', 'c'], [i, 0, 0, 0]);
      expect(state.discardPile).toHaveLength(1);
      expect(state.discardPile[0]).toMatchObject({ kind: 'number', color: state.activeColor });
    }
  });

  test('seed sama hasilnya sama, seed beda hasilnya beda', () => {
    expect(createGame(['a', 'b', 'c'], SEED)).toEqual(createGame(['a', 'b', 'c'], SEED));
    expect(createGame(['a', 'b', 'c'], SEED)).not.toEqual(createGame(['a', 'b', 'c'], [1, 2, 3, 5]));
  });

  test('menolak jumlah pemain di luar 2–10 dan id ganda', () => {
    expect(() => createGame(['a'], SEED)).toThrow(RangeError);
    expect(() => createGame([...'abcdefghijk'], SEED)).toThrow(RangeError);
    expect(() => createGame(['a', 'b', 'a'], SEED)).toThrow();
  });

  test('state bisa disimpan sebagai JSON', () => {
    const state = createGame(['a', 'b', 'c'], SEED);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('efek kartu', () => {
  test('angka: giliran pindah', () => {
    const card = num('red', 1);
    const state = run(table({ a: [card, ...filler()], b: filler(), c: filler() }), play('a', card));
    expect(turnOf(state)).toBe('b');
    expect(state.discardPile.at(-1)).toEqual(card);
    expect(handSize(state, 'a')).toBe(3);
  });

  test('Kompor Mati: pemain berikutnya dilewati', () => {
    const card = act('skip', 'red');
    expect(turnOf(run(table({ a: [card, ...filler()], b: filler(), c: filler() }), play('a', card)))).toBe('c');
  });

  test('Putar Meja: arah berbalik, dan berbalik lagi', () => {
    const first = act('reverse', 'red');
    const second = act('reverse', 'blue');
    let state = table({ a: [first, ...filler()], b: filler(), c: [second, ...filler()] });
    state = run(state, play('a', first));
    expect(turnOf(state)).toBe('c');
    state = run(state, play('c', second));
    expect(turnOf(state)).toBe('a');
  });

  test('berdua: Putar Meja melewati lawan', () => {
    const card = act('reverse', 'red');
    expect(turnOf(run(table({ a: [card, ...filler()], b: filler() }), play('a', card)))).toBe('a');
  });

  test('Tambah Pesanan: ambil 2 dan dilewati', () => {
    const card = act('draw2', 'red');
    const state = run(table({ a: [card, ...filler()], b: filler(), c: filler() }), play('a', card));
    expect(handSize(state, 'b')).toBe(5);
    expect(turnOf(state)).toBe('c');
  });

  test('Tambah Pesanan mengikuti arah yang terbalik', () => {
    const card = act('draw2', 'red');
    const state = run(
      table({ a: [card, ...filler()], b: filler(), c: filler(), d: filler() }, { direction: -1 }),
      play('a', card),
    );
    expect(handSize(state, 'd')).toBe(5);
    expect(turnOf(state)).toBe('c');
  });

  test('Koki Pilih: ganti warna tanpa melewati siapa pun', () => {
    const card = wild();
    const state = run(table({ a: [card, ...filler()], b: filler(), c: filler() }), play('a', card, 'blue'));
    expect(state.activeColor).toBe('blue');
    expect(turnOf(state)).toBe('b');
  });

  test('Kompor Meledak: ganti warna, ambil 4, dan dilewati', () => {
    const card = wild('wild4');
    const state = run(table({ a: [card, ...filler()], b: filler(), c: filler() }), play('a', card, 'green'));
    expect(state.activeColor).toBe('green');
    expect(handSize(state, 'b')).toBe(7);
    expect(turnOf(state)).toBe('c');
  });

  test('kartu pilih warna butuh warna yang valid', () => {
    const card = wild();
    const state = table({ a: [card, ...filler()], b: filler(), c: filler() });
    expect(errorOf(state, play('a', card))).toBe('color-required');
    expect(errorOf(state, { type: 'play', playerId: 'a', cardId: card.id, color: 'purple' })).toBe('color-required');
  });
});

describe('ambil kartu', () => {
  test('tidak cocok: giliran langsung pindah', () => {
    const state = run(table({ a: filler(), b: filler(), c: filler() }), { type: 'draw', playerId: 'a' });
    expect(handSize(state, 'a')).toBe(4);
    expect(turnOf(state)).toBe('b');
  });

  test('cocok: boleh langsung dibuang, tapi hanya kartu itu', () => {
    const drawn = num('red', 9);
    const other = num('red', 1);
    const start = table({ a: [other, ...filler()], b: filler(), c: filler() }, { drawPile: [drawn] });
    const state = run(start, { type: 'draw', playerId: 'a' });
    expect(turnOf(state)).toBe('a');
    expect(errorOf(state, play('a', other))).toBe('card-not-playable');
    expect(errorOf(state, { type: 'draw', playerId: 'a' })).toBe('already-drew');
    expect(turnOf(run(state, play('a', drawn)))).toBe('b');
  });

  test('cocok: boleh disimpan', () => {
    const start = table({ a: filler(), b: filler(), c: filler() }, { drawPile: [num('red', 9)] });
    const state = run(start, { type: 'draw', playerId: 'a' }, { type: 'pass', playerId: 'a' });
    expect(handSize(state, 'a')).toBe(4);
    expect(turnOf(state)).toBe('b');
  });

  test('tidak boleh lewat tanpa mengambil', () => {
    const state = table({ a: filler(), b: filler(), c: filler() });
    expect(errorOf(state, { type: 'pass', playerId: 'a' })).toBe('must-draw-first');
  });

  test('dek habis di tengah pengambilan: buangan dikocok ulang, kartu teratas tetap', () => {
    const card = wild('wild4');
    const buried = [num('blue', 1), num('blue', 2), num('blue', 3), num('blue', 4)];
    const start = table(
      { a: [card, ...filler()], b: filler(), c: filler() },
      { drawPile: [num('green', 9)], discardPile: [...buried, num('red', 5)] },
    );
    const state = run(start, play('a', card, 'red'));
    expect(handSize(state, 'b')).toBe(7);
    expect(state.discardPile).toEqual([card]);
    expect(state.drawPile).toHaveLength(2);
  });

  test('semua kartu ada di tangan: mengambil berarti melewati giliran', () => {
    const start = table({ a: filler(), b: filler(), c: filler() }, { drawPile: [] });
    const state = run(start, { type: 'draw', playerId: 'a' });
    expect(handSize(state, 'a')).toBe(3);
    expect(turnOf(state)).toBe('b');
  });
});

describe('waktu habis', () => {
  test('ambil 1 dan giliran pindah, walau kartunya cocok', () => {
    const start = table({ a: filler(), b: filler(), c: filler() }, { drawPile: [num('red', 9)] });
    const state = timeoutTurn(start);
    expect(handSize(state, 'a')).toBe(4);
    expect(turnOf(state)).toBe('b');
    expect(state.drawnCardId).toBeNull();
  });

  test('sudah mengambil: tidak mengambil lagi', () => {
    const start = table({ a: filler(), b: filler(), c: filler() }, { drawPile: [num('blue', 1), num('red', 9)] });
    const state = timeoutTurn(run(start, { type: 'draw', playerId: 'a' }));
    expect(handSize(state, 'a')).toBe(4);
    expect(turnOf(state)).toBe('b');
  });
});

describe('rebutan', () => {
  test('kartu persis sama boleh dibuang di luar giliran, lalu lanjut dari kursi perebut', () => {
    const same = num('red', 5);
    const state = run(table({ a: filler(), b: filler(), c: [same, ...filler()], d: filler() }), play('c', same));
    expect(state.discardPile.at(-1)).toEqual(same);
    expect(handSize(state, 'c')).toBe(3);
    expect(turnOf(state)).toBe('d');
  });

  test('efek kartu aksi dihitung dari kursi perebut', () => {
    const same = act('draw2', 'red');
    const start = table({ a: filler(), b: [same, ...filler()], c: filler(), d: filler() }, { discardPile: [act('draw2', 'red')] });
    const state = run(start, play('b', same));
    expect(handSize(state, 'c')).toBe(5);
    expect(turnOf(state)).toBe('d');
  });

  test('membatalkan kartu yang baru diambil pemain yang sedang giliran', () => {
    const same = num('red', 5);
    const drawn = num('red', 9);
    const start = table({ a: filler(), b: filler(), c: [same, ...filler()] }, { drawPile: [drawn] });
    const state = run(start, { type: 'draw', playerId: 'a' }, play('c', same));
    expect(state.drawnCardId).toBeNull();
    // Kartunya tetap di tangan, dan sekarang giliran a lagi dari awal.
    expect(handSize(state, 'a')).toBe(4);
    expect(legalActions(state, 'a')).toContainEqual({ type: 'draw', playerId: 'a' });
  });

  test('bisa jadi kartu kemenangan', () => {
    const same = num('red', 5);
    expect(run(table({ a: filler(), b: filler(), c: [same] }), play('c', same)).winnerId).toBe('c');
  });

  test('hanya kartu yang persis sama yang ditawarkan dan diterima', () => {
    const same = num('red', 5);
    const close = num('blue', 5);
    const state = table({ a: filler(), b: [same, close, wild()], c: filler() });
    expect(legalActions(state, 'b')).toEqual([{ type: 'play', playerId: 'b', cardId: same.id }]);
    expect(errorOf(state, play('b', close))).toBe('not-your-turn');
  });
});

describe('nomor giliran', () => {
  test('naik tiap giliran baru, tidak saat masih memilih', () => {
    const start = table({ a: filler(), b: filler() }, { drawPile: [num('red', 9)] });
    const drew = run(start, { type: 'draw', playerId: 'a' });
    expect(drew.turnNumber).toBe(1);
    expect(run(drew, { type: 'pass', playerId: 'a' }).turnNumber).toBe(2);
    expect(timeoutTurn(start).turnNumber).toBe(2);
  });

  test('naik walau pemainnya sama lagi', () => {
    const card = act('skip', 'red');
    const state = run(table({ a: [card, ...filler()], b: filler() }), play('a', card));
    expect(turnOf(state)).toBe('a');
    expect(state.turnNumber).toBe(2);
  });
});

describe('Siap!', () => {
  const card = num('red', 1);
  const oneLeft = () => run(table({ a: [card, num('blue', 2)], b: filler(), c: filler() }), play('a', card));

  test('lupa dan ketahuan: ambil 2, giliran tidak berubah', () => {
    const state = run(oneLeft(), { type: 'catch', playerId: 'c', targetId: 'a' });
    expect(handSize(state, 'a')).toBe(3);
    expect(turnOf(state)).toBe('b');
  });

  test('sudah Siap: tidak bisa ditangkap', () => {
    const state = run(oneLeft(), { type: 'ready', playerId: 'a' });
    expect(errorOf(state, { type: 'catch', playerId: 'b', targetId: 'a' })).toBe('cannot-catch');
  });

  test('status Siap hangus kalau kartunya bertambah', () => {
    const attack = act('draw2', 'red');
    const start = table({ a: [num('blue', 2)], b: filler(), c: [attack, ...filler()] }, { turn: 2 });
    const state = run(start, { type: 'ready', playerId: 'a' }, play('c', attack));
    expect(state.players[0]).toMatchObject({ ready: false });
    expect(handSize(state, 'a')).toBe(3);
  });

  test('hanya berlaku saat sisa 1 kartu', () => {
    const state = oneLeft();
    expect(errorOf(state, { type: 'ready', playerId: 'b' })).toBe('cannot-call-ready');
    expect(errorOf(state, { type: 'catch', playerId: 'a', targetId: 'b' })).toBe('cannot-catch');
    expect(errorOf(state, { type: 'catch', playerId: 'a', targetId: 'a' })).toBe('cannot-catch');
    expect(errorOf(state, { type: 'catch', playerId: 'a', targetId: 'x' })).toBe('cannot-catch');
  });
});

describe('menang dan aksi ilegal', () => {
  test('kartu habis langsung menang, tanpa menjalankan efek kartu terakhir', () => {
    const last = act('draw2', 'red');
    const state = run(table({ a: [last], b: filler(), c: filler() }), play('a', last));
    expect(state.winnerId).toBe('a');
    expect(handSize(state, 'b')).toBe(3);
    expect(errorOf(state, { type: 'draw', playerId: 'b' })).toBe('game-over');
    expect(legalActions(state, 'b')).toEqual([]);
    expect(timeoutTurn(state)).toBe(state);
  });

  test('pemenang mendapat nilai semua kartu lawan', () => {
    const last = num('red', 1);
    const start = table({ a: [last], b: [num('blue', 8), act('skip', 'blue')], c: [wild(), num('green', 0)] });
    expect(roundPoints(start)).toBe(0);
    expect(roundPoints(run(start, play('a', last)))).toBe(8 + 20 + 50 + 0);
  });

  test('menolak aksi yang bukan haknya', () => {
    const mine = num('blue', 8);
    const theirs = num('red', 1);
    const state = table({ a: [mine, ...filler()], b: [theirs, ...filler()], c: filler() });
    expect(errorOf(state, play('b', theirs))).toBe('not-your-turn');
    expect(errorOf(state, { type: 'draw', playerId: 'b' })).toBe('not-your-turn');
    expect(errorOf(state, play('a', theirs))).toBe('card-not-in-hand');
    expect(errorOf(state, play('a', mine))).toBe('card-not-playable');
    expect(errorOf(state, { type: 'draw', playerId: 'x' })).toBe('unknown-player');
    expect(errorOf(state, { type: 'win', playerId: 'a' })).toBe('unknown-action');
  });
});
