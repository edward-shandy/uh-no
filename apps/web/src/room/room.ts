import {
  MAX_PLAYERS, MIN_PLAYERS, applyAction, createGame, endRound, finalists, legalActions, roundPoints, splitIntoTables,
  standings, timeoutTurn,
  type Action, type BotLevel, type GameState, type RandomState,
} from '@uh-no/rules';
import { BOT_NAMES } from '../shared/bot-names.ts';
import {
  EMOTE_GAP_MS, FINAL_DELAY_MS, HECKLE_COOLDOWN_MS, HECKLE_GAP_MS, MAX_ROOM_PLAYERS, MISSES_TO_AUTO, ROUND_MS, TARGET_SCORE, TURN_MS,
  seatedBots,
  type GameView, type PlayerAction, type RoomError, type RoomEvent, type RoomView, type TournamentView,
} from '../shared/protocol.ts';
import { decide, planMoves, type Driver, type Plan } from './bots.ts';

/**
 * Logika room tanpa jaringan, jadi dipakai server maupun browser saat main lawan bot tanpa internet.
 * Semua fungsi mengembalikan room baru.
 */

export interface RoomPlayer {
  readonly id: string;
  /** Rahasia: siapa pun yang punya token ini bisa main sebagai pemain ini. null untuk bot. */
  readonly token: string | null;
  readonly name: string;
  readonly score: number;
  readonly bot: BotLevel | null;
  /** Main otomatis: digerakkan server sampai pemainnya kembali. */
  readonly auto: boolean;
  /** Giliran yang terlewat berturut-turut. */
  readonly missed: number;
}

/** Satu permainan yang sedang atau sudah selesai. */
export interface Table {
  readonly game: GameState;
  readonly event: RoomEvent;
  /** Batas waktu giliran ini. null kalau rondenya selesai. */
  readonly turnEndsAt: number | null;
  /** Yang akan dilakukan bot dan pemain otomatis di meja ini. */
  readonly plans: readonly Plan[];
}

export interface Room {
  readonly code: string;
  /** false saat main sendiri lawan bot: giliran tidak dibatasi waktu. */
  readonly timed: boolean;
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

export function createRoom(code: string, timed = true): Room {
  return {
    code, timed, players: [], roundsStarted: 0, stage: 'single', tables: [], roundEndsAt: null, finalStartsAt: null, pausedAt: null,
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
  if (players.filter((player) => player.bot === null).length >= MAX_ROOM_PLAYERS) {
    // Room penuh: kursi orang yang sudah pergi dan tidak sedang main boleh dipakai.
    const playing = isRoundRunning(room) ? room.tables.flatMap((table) => table.game.players) : [];
    const gone = players.find(({ id, bot }) => bot === null && !connected.has(id) && !playing.some((player) => player.id === id));
    if (!gone) return { ok: false, error: 'room-full' };
    players = players.filter((player) => player !== gone);
  }
  const player = { ...identity, name: uniqueName(identity.name, players), score: 0, bot: null, auto: false, missed: 0 };
  return { ok: true, room: { ...room, players: [...players, player] } };
}

/** Atur jumlah bot. Bot yang tetap ada mempertahankan skornya. */
export function setBots(room: Room, playerId: string, count: number, level: BotLevel, connected: Connected): RoomResult {
  if (hostId(room, connected) !== playerId) return { ok: false, error: 'not-host' };
  if (isRoundRunning(room)) return { ok: false, error: 'round-in-progress' };
  const players: RoomPlayer[] = room.players.filter((player) => player.bot === null);
  for (const [i, name] of BOT_NAMES.slice(0, count).entries()) {
    const id = `bot-${i + 1}`;
    const score = room.players.find((player) => player.id === id)?.score ?? 0;
    players.push({ id, token: null, name: uniqueName(name, players), score, bot: level, auto: false, missed: 0 });
  }
  return { ok: true, room: { ...room, players } };
}

/** Sampai 10 orang main di satu meja, dan bot mengisi sisanya; lebih dari itu jadi turnamen tanpa bot. */
export function startRound(room: Room, playerId: string, connected: Connected, newSeed: NewSeed, now: number): RoomResult {
  if (hostId(room, connected) !== playerId) return { ok: false, error: 'not-host' };
  if (isRoundRunning(room)) return { ok: false, error: 'round-in-progress' };
  const people = room.players.filter((player) => connected.has(player.id));
  const bots = room.players.filter((player) => player.bot !== null);
  const present = [...people, ...bots.slice(0, seatedBots(people.length, bots.length))].map((player) => player.id);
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
    room: replan({
      ...room,
      players: room.players.map((player) => ({ ...player, auto: false, missed: 0, score: isNewMatch ? 0 : player.score })),
      roundsStarted: room.roundsStarted + 1,
      stage: isTournament ? 'heats' : 'single',
      tables: openTables(room, seatings, newSeed, now),
      roundEndsAt: isTournament ? now + ROUND_MS : null,
      finalStartsAt: null,
    }, now),
  };
}

function startFinal(room: Room, newSeed: NewSeed, now: number): Room {
  return replan({
    ...room,
    stage: 'final',
    tables: openTables(room, [finalists(room.tables.map((table) => table.game))], newSeed, now),
    roundEndsAt: now + ROUND_MS,
    finalStartsAt: null,
  }, now);
}

function openTables(room: Room, seatings: string[][], newSeed: NewSeed, now: number): Table[] {
  const seq = Math.max(0, ...room.tables.map((table) => table.event.seq)) + 1;
  return seatings.map((seats) => ({
    game: createGame(seats, newSeed()),
    event: { seq, kind: 'start', playerId: seats[0]!, drew: [] },
    turnEndsAt: room.timed ? now + TURN_MS : null,
    plans: [],
  }));
}

/** Aksi dari pemainnya sendiri. Kalau tadinya main otomatis, ia dianggap sudah kembali. */
export function playAction(room: Room, playerId: string, action: PlayerAction, now: number): RoomResult {
  const result = perform(room, playerId, action, now);
  return result.ok ? { ok: true, room: setAuto(result.room, playerId, false, now) } : result;
}

function perform(room: Room, playerId: string, action: PlayerAction, now: number): RoomResult {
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
  // Skor sampai 500 hanya untuk main satu meja.
  const points = room.stage === 'single' ? roundPoints(game) : 0;
  const players = points === 0 ? room.players : room.players.map((player) =>
    player.id === game.winnerId ? { ...player, score: player.score + points } : player,
  );
  return { ok: true, room: advance({ ...room, players }, index ?? 0, game, event, now) };
}

/** Main otomatis dinyalakan atau dimatikan. */
export function setAuto(room: Room, playerId: string, on: boolean, now: number): Room {
  const player = room.players.find((candidate) => candidate.id === playerId);
  if (!player || player.bot !== null || (player.auto === on && player.missed === 0)) return room;
  const players = room.players.map((other) => (other === player ? { ...other, auto: on, missed: 0 } : other));
  return replan({ ...room, players }, now);
}

/** Jalankan semua yang waktunya sudah tiba. Mengembalikan room yang sama kalau belum ada. */
export function tick(room: Room, now: number, newSeed: NewSeed, connected: Connected): Room {
  if (room.pausedAt !== null) return room;
  if (room.finalStartsAt !== null && now >= room.finalStartsAt) return startFinal(room, newSeed, now);
  if (room.roundEndsAt !== null && now >= room.roundEndsAt) return finishStage({ ...room, tables: room.tables.map(endTable) }, now);
  return room.tables.reduce((current, _, index) => tickTable(current, index, now, connected), room);
}

function tickTable(room: Room, index: number, now: number, connected: Connected): Room {
  const table = room.tables[index]!;
  if (table.turnEndsAt !== null && now >= table.turnEndsAt) return expireTurn(room, index, now, connected);
  const [plan] = table.plans.filter(({ at }) => now >= at).toSorted((a, b) => a.at - b.at);
  if (!plan) return room;
  const action = decide(table.game, plan, driverOf(room, plan.playerId)!.level, table.event.seq);
  const result = action && perform(room, plan.playerId, action, now);
  if (result?.ok) return result.room;
  // Rencana yang ternyata tidak bisa dijalankan dibuang, supaya tidak dicoba terus-menerus.
  return { ...room, tables: room.tables.with(index, { ...table, plans: table.plans.filter((other) => other !== plan) }) };
}

/** Kapan `tick` perlu dipanggil lagi. */
export function nextDeadline(room: Room): number | null {
  const deadlines = [room.roundEndsAt, room.finalStartsAt, ...room.tables.flatMap((table) => [table.turnEndsAt, ...table.plans.map((plan) => plan.at)])];
  const times = deadlines.filter((time) => time !== null);
  return room.pausedAt !== null || times.length === 0 ? null : Math.min(...times);
}

/** Yang terputus langsung dimainkan otomatis mulai giliran berikutnya; yang masih tersambung setelah dua kali terlewat. */
function expireTurn(room: Room, index: number, now: number, connected: Connected): Room {
  const table = room.tables[index]!;
  const before = table.game;
  const game = timeoutTurn(before);
  const { id } = before.players[before.turn]!;
  const players = room.players.map((player) => {
    if (player.id !== id) return player;
    const missed = player.missed + 1;
    return { ...player, missed, auto: player.auto || missed >= MISSES_TO_AUTO || !connected.has(id) };
  });
  const event: RoomEvent = { seq: table.event.seq + 1, kind: 'timeout', playerId: id, drew: cardsDrawn(before, game) };
  return advance({ ...room, players }, index, game, event, now);
}

function advance(room: Room, index: number, game: GameState, event: RoomEvent, now: number): Room {
  const table = room.tables[index]!;
  const next: Table = { ...table, game, event, turnEndsAt: turnDeadline(room, table, game, now) };
  return replan(finishStage({ ...room, tables: room.tables.with(index, next) }, now), now);
}

/** Perbarui rencana bot dan pemain otomatis. Dipanggil tiap kali meja atau pemainnya berubah. */
function replan(room: Room, now: number): Room {
  const tables = room.tables.map((table) => {
    const plans = planMoves(table.game, (id) => driverOf(room, id), table.plans, table.event.seq, now);
    const same = plans.length === table.plans.length && plans.every((plan, i) => plan === table.plans[i]);
    return same ? table : { ...table, plans };
  });
  return { ...room, tables };
}

function driverOf(room: Room, playerId: string): Driver | null {
  const player = room.players.find((candidate) => candidate.id === playerId);
  if (player?.bot) return { level: player.bot, onlyOwnTurn: false };
  return player?.auto ? { level: 'normal', onlyOwnTurn: true } : null;
}

function endTable(table: Table): Table {
  return isRunning(table) ? { ...table, game: endRound(table.game), turnEndsAt: null, plans: [] } : table;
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
    tables: room.tables.map((table) => (isRunning(table) ? {
      ...table,
      turnEndsAt: room.timed ? now + TURN_MS : null,
      plans: table.plans.map((plan) => ({ ...plan, at: plan.at + gap })),
    } : table)),
    roundEndsAt: room.roundEndsAt && room.roundEndsAt + gap,
    finalStartsAt: room.finalStartsAt && room.finalStartsAt + gap,
    pausedAt: null,
  };
}

function turnDeadline(room: Room, table: Table, game: GameState, now: number): number | null {
  if (game.winnerId !== null || !room.timed) return null;
  return game.turnNumber === table.game.turnNumber ? table.turnEndsAt : now + TURN_MS;
}

function cardsDrawn(before: GameState, after: GameState): RoomEvent['drew'] {
  return after.players.flatMap((player, seat) => {
    const count = player.hand.length - before.players[seat]!.hand.length;
    return count > 0 ? [{ playerId: player.id, count }] : [];
  });
}

/** Nomor tiap pemain yang sedang ikut obrolan suara. */
export type Voices = ReadonlyMap<string, number>;

/** Yang boleh dilihat satu pemain. Satu-satunya jalan keluar data room ke client. */
export function viewFor(room: Room, playerId: string, connected: Connected, now: number, voices: Voices = new Map()): RoomView {
  const table = tableSeenBy(room, playerId);
  return {
    code: room.code,
    youId: playerId,
    hostId: hostId(room, connected),
    players: room.players.map(({ id, name, score, bot, auto }) => ({
      id, name, score, bot, auto, connected: bot !== null || connected.has(id), voice: voices.get(id) ?? null,
    })),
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

/** Reaksi hanya untuk yang duduk di meja yang sedang dilihatnya. null berarti boleh. */
export function emoteError(room: Room, playerId: string, lastAt: number | undefined, now: number): RoomError | null {
  if (tableIndexOf(room, playerId) === null) return 'cannot-emote';
  return lastAt !== undefined && now - lastAt < EMOTE_GAP_MS ? 'too-soon' : null;
}

export function seesSameTable(room: Room, playerId: string, otherId: string): boolean {
  return tableSeenBy(room, playerId) === tableSeenBy(room, otherId);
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
