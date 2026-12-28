import type { RandomState } from '@uh-no/rules';
import { DurableObject } from 'cloudflare:workers';
import {
  CLOSE, MAX_CALL, PING, PONG, parseClientMessage,
  type ClientMessage, type EmoteKind, type HeckleKind, type RoomError, type ServerMessage,
} from '../shared/protocol.ts';
import {
  addPlayer, createRoom, emoteError, findByToken, heckleError, isConcerned, nextDeadline, pause, playAction, resume, seesSameTable,
  setAuto, setBots, startRound, tick, viewFor,
  type Connected, type Room, type RoomResult, type Voices,
} from '../room/room.ts';
import { iceServers, type TurnKey } from './ice.ts';

/** Ganti kalau bentuk Room berubah, supaya room lama dianggap tidak ada. */
const ROOM_KEY = 'room-v3';
/** Kapan orang terakhir pergi. Tidak ada kalau masih ada yang tersambung. */
const EMPTY_SINCE_KEY = 'emptySince';
/** Nomor obrolan suara terakhir yang dibagikan. */
const LAST_VOICE_KEY = 'lastVoice';
/** Client rajin mengirim ping, tapi browser bisa menahannya sampai 1 menit di tab yang tidak dibuka. */
const SILENT_LIMIT_MS = 90_000;
const SWEEP_MS = 60_000;
/**
 * Jatah pesan tiap koneksi: 100 sekaligus, lalu 10 per detik. Pesan penyambung suara dihitung seperempat,
 * karena masuk obrolan berisi sembilan orang mengirim ratusan sekaligus.
 */
const ALLOWANCE = 100;
const ALLOWANCE_PER_MS = 10 / 1000;
const EMPTY_ROOM_TTL_MS = 24 * 60 * 60 * 1000;

interface Attachment {
  /** null sampai pemain mengirim join. */
  playerId: string | null;
  openedAt: number;
  /** Nomor di obrolan suara. Menempel pada koneksi, jadi hilang sendiri kalau orangnya terputus. */
  voice: number | null;
}

/** Satu room = satu Durable Object. Hanya mengurus koneksi, jadwal, dan penyimpanan; logikanya di room.ts. */
export class RoomObject extends DurableObject {
  // Object bisa ditidurkan di antara pesan, jadi state selalu dimuat dari storage.
  private room: Room | null = this.ctx.storage.kv.get<Room>(ROOM_KEY) ?? null;
  /** Cukup di memori: kalau hilang karena object ditidurkan, paling-paling satu gangguan lebih cepat. */
  private readonly heckleLog = new Map<string, number>();
  private readonly emoteLog = new Map<string, number>();

  private readonly allowances = new WeakMap<WebSocket, { left: number; at: number }>();

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /** false kalau kodenya sudah dipakai. */
  async create(code: string): Promise<boolean> {
    if (this.room) return false;
    this.save(createRoom(code));
    await this.schedule();
    return true;
  }

  override fetch(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, openedAt: Date.now(), voice: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    // Baru ditolak di sini, bukan di fetch(): menutup sebelum tersambung membuat client tidak menerima alasannya.
    if (!this.room) return reject(socket, 'room-not-found', CLOSE.roomNotFound);
    const message = parseClientMessage(raw);
    // Client menyambung lagi sendiri, dan itu juga dibatasi di index.ts.
    if (!this.spend(socket, message?.type === 'rtc' ? 0.25 : 1)) return socket.close(1008, 'too many messages');
    if (!message) return send(socket, { type: 'error', error: 'bad-message' });

    const { playerId } = attachmentOf(socket);
    if (message.type === 'join') {
      if (playerId === null) await this.join(socket, this.room, message.name, message.token);
      return;
    }
    if (playerId === null) return send(socket, { type: 'error', error: 'not-joined' });
    await this.handle(socket, this.room, playerId, message);
  }

  /** false kalau koneksi ini mengirim terlalu banyak pesan. */
  private spend(socket: WebSocket, cost: number): boolean {
    const now = Date.now();
    const { left, at } = this.allowances.get(socket) ?? { left: ALLOWANCE, at: now };
    const rest = Math.min(ALLOWANCE, left + (now - at) * ALLOWANCE_PER_MS) - cost;
    this.allowances.set(socket, { left: Math.max(rest, 0), at: now });
    return rest >= 0;
  }

  private async handle(
    socket: WebSocket, room: Room, playerId: string, message: Exclude<ClientMessage, { type: 'join' }>,
  ): Promise<void> {
    const now = Date.now();
    switch (message.type) {
      case 'start':
        return this.update(socket, startRound(room, playerId, this.connected(), newSeed, now));
      case 'action':
        return this.update(socket, playAction(room, playerId, message.action, now));
      case 'bots':
        return this.update(socket, setBots(room, playerId, message.count, message.level, this.connected()));
      case 'auto':
        this.save(setAuto(room, playerId, message.on, now));
        this.broadcast();
        return this.schedule();
      case 'heckle':
        return this.heckle(socket, room, playerId, message.kind);
      case 'emote':
        return this.emote(socket, room, playerId, message.kind);
      case 'voice':
        return this.voice(socket, message.on);
      case 'rtc':
        return this.relay(socket, message.to, message.data);
    }
  }

  override async webSocketClose(): Promise<void> {
    await this.connectionsChanged();
  }

  override async webSocketError(): Promise<void> {
    await this.connectionsChanged();
  }

  /** Satu alarm untuk tiga hal: waktu permainan yang tiba, bersih-bersih koneksi mati, dan menghapus room kosong. */
  override async alarm(): Promise<void> {
    if (!this.room) return;
    const emptySince = this.ctx.storage.kv.get<number>(EMPTY_SINCE_KEY);
    if (emptySince !== undefined && Date.now() >= emptySince + EMPTY_ROOM_TTL_MS) {
      this.room = null;
      return this.ctx.storage.deleteAll();
    }
    this.closeSilentSockets();
    const connected = this.connected();
    if (connected.size > 0) this.save(tick(this.room, Date.now(), newSeed, connected));
    await this.connectionsChanged();
  }

  private async join(socket: WebSocket, room: Room, name: string, token: string | undefined): Promise<void> {
    let player = findByToken(room, token);
    if (player) {
      for (const other of this.ctx.getWebSockets()) {
        if (attachmentOf(other).playerId === player.id) other.close(CLOSE.replaced, 'replaced');
      }
      this.save(setAuto(room, player.id, false, Date.now()));
    } else {
      token = crypto.randomUUID();
      const identity = { id: crypto.randomUUID(), token, name };
      const result = addPlayer(room, identity, this.connected());
      if (!result.ok) return reject(socket, result.error, CLOSE.roomFull);
      this.save(result.room);
      player = result.room.players.at(-1)!;
    }
    socket.serializeAttachment({ ...attachmentOf(socket), playerId: player.id });
    send(socket, { type: 'joined', playerId: player.id, token: token! });
    await this.connectionsChanged();
  }

  private heckle(socket: WebSocket, room: Room, playerId: string, kind: HeckleKind): void {
    const now = Date.now();
    const error = heckleError(room, playerId, this.heckleLog, now);
    if (error) return send(socket, { type: 'error', error });
    this.heckleLog.set(playerId, now);
    for (const other of this.ctx.getWebSockets()) {
      if (attachmentOf(other).playerId !== null) send(other, { type: 'heckle', kind, playerId });
    }
  }

  private emote(socket: WebSocket, room: Room, playerId: string, kind: EmoteKind): void {
    const now = Date.now();
    const error = emoteError(room, playerId, this.emoteLog.get(playerId), now);
    if (error) return send(socket, { type: 'error', error });
    this.emoteLog.set(playerId, now);
    for (const other of this.ctx.getWebSockets()) {
      const viewer = attachmentOf(other).playerId;
      if (viewer !== null && seesSameTable(room, playerId, viewer)) send(other, { type: 'emote', kind, playerId });
    }
  }

  private async voice(socket: WebSocket, on: boolean): Promise<void> {
    if (on) {
      const servers = await iceServers(this.env as TurnKey);
      // Diperiksa setelah menunggu, karena orang lain bisa masuk di antaranya.
      const others = this.callers().filter((other) => other !== socket);
      if (others.length >= MAX_CALL) return send(socket, { type: 'error', error: 'call-full' });
      send(socket, { type: 'call', iceServers: servers });
    }
    const { kv } = this.ctx.storage;
    const voice = on ? (kv.get<number>(LAST_VOICE_KEY) ?? 0) + 1 : null;
    if (voice !== null) kv.put(LAST_VOICE_KEY, voice);
    socket.serializeAttachment({ ...attachmentOf(socket), voice });
    this.broadcast();
  }

  /** Suaranya sendiri langsung antar browser; yang lewat sini hanya pesan untuk menyambungkannya. */
  private relay(socket: WebSocket, to: number, data: object): void {
    const from = attachmentOf(socket).voice;
    const target = this.callers().find((other) => attachmentOf(other).voice === to);
    if (from !== null && target && target !== socket) send(target, { type: 'rtc', from, data });
  }

  private callers(): WebSocket[] {
    return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN && attachmentOf(socket).voice !== null);
  }

  private async update(socket: WebSocket, result: RoomResult): Promise<void> {
    if (!result.ok) return send(socket, { type: 'error', error: result.error });
    const before = this.room!;
    this.save(result.room);
    this.broadcast((playerId) => isConcerned(before, result.room, playerId));
    await this.schedule();
  }

  private async connectionsChanged(): Promise<void> {
    if (!this.room) return;
    const now = Date.now();
    this.save(this.connected().size === 0 ? pause(this.room, now) : resume(this.room, now));
    this.broadcast();
    await this.schedule();
  }

  private async schedule(): Promise<void> {
    const { kv } = this.ctx.storage;
    const now = Date.now();
    if (this.connected().size > 0) {
      kv.delete(EMPTY_SINCE_KEY);
      return this.ctx.storage.setAlarm((this.room && nextDeadline(this.room)) ?? now + SWEEP_MS);
    }
    const emptySince = kv.get<number>(EMPTY_SINCE_KEY) ?? now;
    kv.put(EMPTY_SINCE_KEY, emptySince);
    await this.ctx.storage.setAlarm(emptySince + EMPTY_ROOM_TTL_MS);
  }

  /** HP yang kehilangan sinyal sering tidak sempat menutup koneksinya, jadi dianggap pergi kalau lama diam. */
  private closeSilentSockets(): void {
    for (const socket of this.ctx.getWebSockets()) {
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
      const lastSeen = Math.max(lastPing, attachmentOf(socket).openedAt);
      if (Date.now() - lastSeen > SILENT_LIMIT_MS) socket.close(1001, 'silent');
    }
  }

  private save(room: Room): void {
    if (room === this.room) return;
    this.room = room;
    this.ctx.storage.kv.put(ROOM_KEY, room);
  }

  private broadcast(isAudience: (playerId: string) => boolean = () => true): void {
    if (!this.room) return;
    const connected = this.connected();
    const now = Date.now();
    const voices: Voices = new Map(this.callers().map((socket) => attachmentOf(socket)).map(({ playerId, voice }) => [playerId!, voice!]));
    for (const socket of this.ctx.getWebSockets()) {
      const { playerId } = attachmentOf(socket);
      if (playerId === null || !isAudience(playerId)) continue;
      send(socket, { type: 'state', view: viewFor(this.room, playerId, connected, now, voices) });
    }
  }

  private connected(): Connected {
    const open = this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN);
    return new Set(open.map((socket) => attachmentOf(socket).playerId).filter((id) => id !== null));
  }
}

function newSeed(): RandomState {
  const [a, b, c, d] = crypto.getRandomValues(new Uint32Array(4));
  return [a!, b!, c!, d!];
}

function attachmentOf(socket: WebSocket): Attachment {
  return socket.deserializeAttachment() as Attachment;
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function reject(socket: WebSocket, error: RoomError, code: number): void {
  send(socket, { type: 'error', error });
  socket.close(code, error);
}
