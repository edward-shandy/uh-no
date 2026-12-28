import type { ClientMessage, HeckleKind, PlayerAction, RoomView, ServerMessage } from '../src/shared/protocol.ts';

export const BASE_URL = 'http://localhost:4173';

/** Server membatasi permintaan per alamat internet, jadi tiap pemain di tes punya alamatnya sendiri. */
export const randomAddress = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join('.')}`;

export function postRoom(headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${BASE_URL}/api/rooms`, { method: 'POST', headers: { 'CF-Connecting-IP': randomAddress(), ...headers } });
}

export async function createRoom(): Promise<string> {
  const response = await postRoom();
  return ((await response.json()) as { code: string }).code;
}

/** Pemain tanpa browser: bicara langsung ke server lewat WebSocket, jadi bisa mengirim apa saja. */
export class RawPlayer {
  readonly received: ServerMessage[] = [];
  readonly rawReceived: string[] = [];
  closeCode: number | null = null;
  private readonly socket: WebSocket;
  private waiters: (() => void)[] = [];
  private playing = false;
  private thinkMs = 0;
  private lastSeq = 0;

  constructor(code: string) {
    this.socket = new WebSocket(`${BASE_URL.replace('http', 'ws')}/api/rooms/${code}/ws`, { headers: { 'CF-Connecting-IP': randomAddress() } } as unknown as string[]);
    this.socket.onmessage = (event) => {
      this.rawReceived.push(event.data as string);
      this.received.push(JSON.parse(event.data as string) as ServerMessage);
      this.takeTurn();
      this.wake();
    };
    this.socket.onclose = (event) => {
      this.closeCode = event.code;
      this.wake();
    };
  }

  static async join(code: string, name: string, token?: string): Promise<RawPlayer> {
    const player = new RawPlayer(code);
    await player.opened();
    player.send({ type: 'join', name, ...(token && { token }) });
    await player.until(() => player.identity !== undefined && player.maybeView !== undefined);
    return player;
  }

  async opened(): Promise<void> {
    if (this.socket.readyState === WebSocket.CONNECTING) {
      await new Promise((resolve) => this.socket.addEventListener('open', resolve, { once: true }));
    }
  }

  get identity() {
    return this.received.find((message) => message.type === 'joined');
  }
  get maybeView(): RoomView | undefined {
    return this.received.findLast((message) => message.type === 'state')?.view;
  }
  get view(): RoomView {
    return this.maybeView!;
  }
  get heckles(): { kind: HeckleKind; playerId: string }[] {
    return this.received.filter((message) => message.type === 'heckle');
  }
  get errors(): string[] {
    return this.received.flatMap((message) => (message.type === 'error' ? [message.error] : []));
  }

  send(message: ClientMessage): void {
    this.sendRaw(JSON.stringify(message));
  }
  sendRaw(data: string): void {
    this.socket.send(data);
  }
  act(action: PlayerAction): void {
    this.send({ type: 'action', action });
  }
  /** Mulai sekarang main sendiri tiap kali gilirannya tiba. Beri `thinkMs` kalau ada browser yang harus sempat melihatnya. */
  autoplay(thinkMs = 0): void {
    this.playing = true;
    this.thinkMs = thinkMs;
    this.takeTurn();
  }
  private takeTurn(): void {
    const view = this.maybeView;
    if (!this.playing || !view?.game || view.game.result || view.game.turnId !== view.youId) return;
    // Kiriman ulang keadaan yang sama jangan dijawab dua kali.
    if (view.event!.seq === this.lastSeq) return;
    this.lastSeq = view.event!.seq;
    if (this.thinkMs === 0) this.act(nextAction(view));
    else setTimeout(() => this.act(nextAction(view)), this.thinkMs);
  }
  close(): void {
    this.socket.close();
  }

  /** Kirim sesuatu yang harus ditolak, lalu kembalikan alasan penolakannya. */
  async rejected(send: () => void): Promise<string> {
    const before = this.errors.length;
    send();
    await this.until(() => this.errors.length > before);
    return this.errors.at(-1)!;
  }

  async until(condition: () => boolean, timeoutMs = 5000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!condition()) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`Menunggu terlalu lama. Pesan terakhir: ${this.rawReceived.at(-1)}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => (clearTimeout(timer), resolve()));
      });
    }
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const wake of waiters) wake();
  }
}

/** Langkah sederhana: buang kartu pertama yang bisa, kalau tidak ada ambil atau simpan. */
export function nextAction(view: RoomView): PlayerAction {
  const { options } = view.game!;
  const cardId = options.play[0];
  if (cardId !== undefined) return { type: 'play', cardId, color: 'green' };
  return { type: options.pass ? 'pass' : 'draw' };
}
