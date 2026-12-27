import {
  MAX_PLAYERS, MIN_PLAYERS, applyAction, createGame, endRound, finalists, legalActions, roundPoints, splitIntoTables,
  standings, timeoutTurn,
  type Action, type GameState, type RandomState,
} from '@uh-no/rules';
import {
  FINAL_DELAY_MS, HECKLE_COOLDOWN_MS, HECKLE_GAP_MS, MAX_ROOM_PLAYERS, ROUND_MS, TARGET_SCORE, TURN_MS,
  type GameView, type PlayerAction, type RoomError, type RoomEvent, type RoomView, type TournamentView,
} from '../shared/protocol.ts';

/** Logika room tanpa jaringan, supaya gampang dites. Semua fungsi mengembalikan room baru. */

export interface RoomPlayer {
  readonly id: string;
  /** Rahasia: siapa pun yang punya token ini bisa main sebagai pemain ini. */
  readonly token: string;
  readonly name: string;
  readonly score: number;
}

/** Satu permainan yang sedang atau sudah selesai. */
export interface Table {
  readonly game: GameState;
  readonly event: RoomEvent;
  /** Batas waktu giliran ini. null kalau rondenya selesai. */
  readonly turnEndsAt: number | null;
}

export interface Room {
  readonly code: string;
  /** Urutan masuk. Pemain yang terputus tetap ada supaya bisa kembali. */
  readonly players: readonly RoomPlayer[];
  readonly roundsStarted: number;
  /** `single`: satu meja dengan skor. `heats` lalu `final`: turnamen. */
  readonly stage: 'single' | 'heats' | 'final';
  /** Ronde yang sedang atau terakhir dimainkan. Lebih dari satu hanya di `heats`. */
  readonly tables: readonly Table[];
  /** Batas waktu ronde turnamen. */
  readonly roundEndsAt: number | null;
  /** Terisi setelah semua meja `heats` selesai. */
  readonly finalStartsAt: number | null;
  /** Sejak kapan semua orang pergi. Selama terisi, tidak ada waktu yang berjalan. */
  readonly pausedAt: number | null;
}

/** Id pemain yang sedang tersambung. */
export type Connected = ReadonlySet<string>;
/** Dipanggil sekali untuk tiap kocokan, supaya kartu satu meja tidak bisa menebak meja lain. */
export type NewSeed = () => RandomState;
export type RoomResult = { ok: true; room: Room } | { ok: false; error: RoomError };

export function createRoom(code: string): Room {
  return {
    code, players: [], roundsStarted: 0, stage: 'single', tables: [], roundEndsAt: null, finalStartsAt: null, pausedAt: null,
  };
}

export function findByToken(room: Room, token: string | undefined): RoomPlayer | undefined {
  return token === undefined ? undefined : room.players.find((player) => player.token === token);
}

export function addPlayer(
  room: Room,
  identity: { id: string; token: string; name: string },
  connected: Connected,
): RoomResult {
  let players = room.players;
  if (players.length >= MAX_ROOM_PLAYERS) {
    // Room penuh: kursi orang yang sudah pergi dan tidak sedang main boleh dipakai.
    const playing = isRoundRunning(room) ? room.tables.flatMap((table) => table.game.players) : [];
    const gone = players.find(({ id }) => !connected.has(id) && !playing.some((player) => player.id === id));
    if (!gone) return { ok: false, error: 'room-full' };
    players = players.filter((player) => player !== gone);
  }
  const player = { ...identity, name: uniqueName(identity.name, players), score: 0 };
  return { ok: true, room: { ...room, players: [...players, player] } };
}

/** Sampai 10 orang main di satu meja; lebih dari itu jadi turnamen. */
export function startRound(room: Room, playerId: string, connected: Connected, newSeed: NewSeed, now: number): RoomResult {
  if (hostId(room, connected) !== playerId) return { ok: false, error: 'not-host' };
  if (isRoundRunning(room)) return { ok: false, error: 'round-in-progress' };
  const present = room.players.filter((player) => connected.has(player.id)).map((player) => player.id);
  if (present.length < MIN_PLAYERS) return { ok: false, error: 'not-enough-players' };

  const isTournament = present.length > MAX_PLAYERS;
  // Pemain pertama bergeser tiap ronde.
  const first = room.roundsStarted % present.length;
  const seatings = isTournament
    ? splitIntoTables(present, newSeed())
    : [[...present.slice(first), ...present.slice(0, first)]];
  const isNewMatch = championId(room) !== null;
  return {
    ok: true,
    room: {
      ...room,
      players: isNewMatch ? room.players.map((player) => ({ ...player, score: 0 })) : room.players,
      roundsStarted: room.roundsStarted + 1,
      stage: isTournament ? 'heats' : 'single',
      tables: openTables(room, seatings, newSeed, now),
      roundEndsAt: isTournament ? now + ROUND_MS : null,
      finalStartsAt: null,
    },
  };
}

function startFinal(room: Room, newSeed: NewSeed, now: number): Room {
  return {
    ...room,
    stage: 'final',
    tables: openTables(room, [finalists(room.tables.map((table) => table.game))], newSeed, now),
    roundEndsAt: now + ROUND_MS,
    finalStartsAt: null,
  };
}

function openTables(room: Room, seatings: string[][], newSeed: NewSeed, now: number): Table[] {
  const seq = Math.max(0, ...room.tables.map((table) => table.event.seq)) + 1;
  return seatings.map((seats) => ({
    game: createGame(seats, newSeed()),
    event: { seq, kind: 'start', playerId: seats[0]!, drew: [] },
    turnEndsAt: now + TURN_MS,
  }));
}

export function playAction(room: Room, playerId: string, action: PlayerAction, now: number): RoomResult {
  const index = tableIndexOf(room, playerId);
  const table = room.tables[index ?? 0];
  if (!table) return { ok: false, error: 'no-game' };
  const before = table.game;
  const result = applyAction(before, { ...action, playerId } as Action);
  if (!result.ok) return result;
  const game = result.state;

  const jumpedIn = action.type === 'play' && before.players[before.turn]!.id !== playerId;
  const event: RoomEvent = {
    seq: table.event.seq + 1,
    kind: action.type,
    playerId,
    ...(jumpedIn && { jumpIn: true }),
    ...(action.type === 'play' && { card: game.discardPile.at(-1)! }),
    ...(action.type === 'catch' && { targetId: action.targetId }),
    drew: cardsDrawn(before, game),
  };
  const tables = room.tables.with(index ?? 0, { game, event, turnEndsAt: turnDeadline(table, game, now) });
  // Skor sampai 500 hanya untuk main satu meja.
  const points = room.stage === 'single' ? roundPoints(game) : 0;
  const players = points === 0 ? room.players : room.players.map((player) =>
    player.id === game.winnerId ? { ...player, score: player.score + points } : player,
  );
  return { ok: true, room: finishStage({ ...room, players, tables }, now) };
}

/** Jalankan semua yang waktunya sudah tiba. Mengembalikan room yang sama kalau belum ada. */
export function tick(room: Room, now: number, newSeed: NewSeed): Room {
  if (room.pausedAt !== null) return room;
  if (room.finalStartsAt !== null && now >= room.finalStartsAt) return startFinal(room, newSeed, now);
  const timeUp = room.roundEndsAt !== null && now >= room.roundEndsAt;
  const tables = room.tables.map((table) => (timeUp ? endTable(table) : expireTurn(table, now)));
  return tables.every((table, i) => table === room.tables[i]) ? room : finishStage({ ...room, tables }, now);
}

/** Kapan `tick` perlu dipanggil lagi. */
export function nextDeadline(room: Room): number | null {
  const deadlines = [room.roundEndsAt, room.finalStartsAt, ...room.tables.map((table) => table.turnEndsAt)];
  const times = deadlines.filter((time) => time !== null);
  return room.pausedAt !== null || times.length === 0 ? null : Math.min(...times);
}

function expireTurn(table: Table, now: number): Table {
  if (table.turnEndsAt === null || now < table.turnEndsAt) return table;
  const before = table.game;
  const game = timeoutTurn(before);
  const event: RoomEvent = {
    seq: table.event.seq + 1,
    kind: 'timeout',
    playerId: before.players[before.turn]!.id,
    drew: cardsDrawn(before, game),
  };
  return { game, event, turnEndsAt: turnDeadline(table, game, now) };
}

function endTable(table: Table): Table {
  return isRunning(table) ? { ...table, game: endRound(table.game), turnEndsAt: null } : table;
}

/** Kalau semua meja turnamen selesai: jadwalkan final, atau turnamennya tamat. */
function finishStage(room: Room, now: number): Room {
  if (room.stage === 'single' || room.tables.some(isRunning)) return room;
  return { ...room, roundEndsAt: null, finalStartsAt: room.stage === 'heats' ? now + FINAL_DELAY_MS : null };
}

/** Semua orang pergi: hentikan semua waktu supaya game tidak jalan sendiri. */
export function pause(room: Room, now: number): Room {
  return room.pausedAt === null ? { ...room, pausedAt: now } : room;
}

/** Ada yang kembali: giliran dapat waktu penuh lagi, batas ronde lanjut dari sisanya. */
export function resume(room: Room, now: number): Room {
  if (room.pausedAt === null) return room;
  const gap = now - room.pausedAt;
  return {
    ...room,
    tables: room.tables.map((table) => (isRunning(table) ? { ...table, turnEndsAt: now + TURN_MS } : table)),
    roundEndsAt: room.roundEndsAt && room.roundEndsAt + gap,
    finalStartsAt: room.finalStartsAt && room.finalStartsAt + gap,
    pausedAt: null,
  };
}

function turnDeadline(table: Table, game: GameState, now: number): number | null {
  if (game.winnerId !== null) return null;
  return game.turnNumber === table.game.turnNumber ? table.turnEndsAt : now + TURN_MS;
}

function cardsDrawn(before: GameState, after: GameState): RoomEvent['drew'] {
  return after.players.flatMap((player, seat) => {
    const count = player.hand.length - before.players[seat]!.hand.length;
    return count > 0 ? [{ playerId: player.id, count }] : [];
  });
}

/** Yang boleh dilihat satu pemain. Satu-satunya jalan keluar data room ke client. */
export function viewFor(room: Room, playerId: string, connected: Connected, now: number): RoomView {
  const table = tableSeenBy(room, playerId);
  return {
    code: room.code,
    youId: playerId,
    hostId: hostId(room, connected),
    players: room.players.map(({ id, name, score }) => ({ id, name, score, connected: connected.has(id) })),
    championId: championId(room),
    game: table && gameViewFor(table.game, playerId, msLeft(table.turnEndsAt, now)),
    tournament: tournamentViewFor(room, playerId, now),
    event: table && table.event,
  };
}

/** Kapan tiap penonton terakhir mengganggu. */
export type HeckleLog = ReadonlyMap<string, number>;

/** Yang boleh mengganggu hanya penonton meja yang sedang main. null berarti boleh. */
export function heckleError(room: Room, playerId: string, log: HeckleLog, now: number): RoomError | null {
  const table = tableSeenBy(room, playerId);
  if (!table || !isRunning(table) || tableIndexOf(room, playerId) !== null) return 'cannot-heckle';
  const mine = log.get(playerId) ?? -Infinity;
  const latest = Math.max(-Infinity, ...log.values());
  return now - mine < HECKLE_COOLDOWN_MS || now - latest < HECKLE_GAP_MS ? 'too-soon' : null;
}

/** Pemain yang mejanya masih jalan tidak perlu dikabari soal meja lain. */
export function isConcerned(before: Room, after: Room, playerId: string): boolean {
  const table = tableSeenBy(after, playerId);
  return !table || !isRunning(table) || table !== tableSeenBy(before, playerId);
}

/** Meja sendiri; di luar babak pertama semua orang melihat meja yang sama. */
function tableSeenBy(room: Room, playerId: string): Table | null {
  const index = room.stage === 'heats' ? tableIndexOf(room, playerId) : 0;
  return (index !== null && room.tables[index]) || null;
}

function tableIndexOf(room: Room, playerId: string): number | null {
  const index = room.tables.findIndex((table) => table.game.players.some((player) => player.id === playerId));
  return index === -1 ? null : index;
}

function tournamentViewFor(room: Room, playerId: string, now: number): TournamentView | null {
  if (room.stage === 'single') return null;
  return {
    stage: room.stage,
    tables: room.tables.map((table) => {
      const done = !isRunning(table);
      // Peringkat meja yang masih main tidak dikirim: urutan saat seri akan membocorkan nilai kartu di tangan.
      const players = done
        ? standings(table.game)
        : table.game.players.toSorted((a, b) => a.hand.length - b.hand.length);
      return { done, standings: players.map(({ id, hand }) => ({ id, cardCount: hand.length })) };
    }),
    yourTable: tableIndexOf(room, playerId),
    roundMsLeft: msLeft(room.roundEndsAt, now),
    finalMsLeft: msLeft(room.finalStartsAt, now),
  };
}

function msLeft(deadline: number | null, now: number): number | null {
  return deadline === null ? null : Math.max(0, deadline - now);
}

function gameViewFor(game: GameState, playerId: string, turnMsLeft: number | null): GameView {
  const actions = legalActions(game, playerId);
  const has = (type: Action['type']) => actions.some((action) => action.type === type);
  return {
    seats: game.players.map(({ id, hand, ready }) => ({ id, cardCount: hand.length, ready })),
    turnId: game.players[game.turn]!.id,
    turnMsLeft,
    direction: game.direction,
    topCard: game.discardPile.at(-1)!,
    activeColor: game.activeColor,
    drawPileCount: game.drawPile.length,
    hand: [...(game.players.find((player) => player.id === playerId)?.hand ?? [])],
    options: {
      play: [...new Set(actions.flatMap((action) => (action.type === 'play' ? [action.cardId] : [])))],
      draw: has('draw'),
      pass: has('pass'),
      ready: has('ready'),
      catch: actions.flatMap((action) => (action.type === 'catch' ? [action.targetId] : [])),
    },
    result: game.winnerId === null ? null : { winnerId: game.winnerId, points: roundPoints(game) },
  };
}

/** Host adalah pemain tersambung yang paling lama di room, jadi pindah sendiri kalau ia pergi. */
function hostId(room: Room, connected: Connected): string | null {
  return room.players.find((player) => connected.has(player.id))?.id ?? null;
}

function championId(room: Room): string | null {
  return room.players.find((player) => player.score >= TARGET_SCORE)?.id ?? null;
}

function isRunning(table: Table): boolean {
  return table.game.winnerId === null;
}

/** Jeda menuju final juga dihitung, supaya turnamennya tidak bisa ditimpa ronde baru. */
function isRoundRunning(room: Room): boolean {
  return room.stage === 'heats' || room.tables.some(isRunning);
}

function uniqueName(name: string, players: readonly RoomPlayer[]): string {
  const taken = new Set(players.map((player) => player.name.toLowerCase()));
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} ${n}`;
  return candidate;
}
