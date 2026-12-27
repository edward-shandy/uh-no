import type { ClientMessage, IceServer, RoomView } from '../../shared/protocol.ts';

/**
 * Obrolan suara satu room. Tiap orang tersambung langsung ke semua orang lain yang ikut, jadi suaranya tidak pernah
 * lewat server game; server hanya meneruskan pesan yang dibutuhkan dua browser untuk saling menemukan.
 * Orang dibedakan dengan nomor dari server, yang selalu baru tiap kali masuk. Diangkat dari Dicenasty.
 */

/** `listening`: ikut tanpa mikrofon, karena tidak ada atau tidak diizinkan. */
export type VoiceState = 'off' | 'connecting' | 'live' | 'muted' | 'listening';

export interface VoiceSnapshot {
  state: VoiceState;
  /** Ada orang lain di obrolan, tapi belum tersambung ke siapa pun. */
  linking: boolean;
  /** Nomor yang sedang terdengar bicara. */
  talking: ReadonlySet<number>;
}

/** `attempt` menandai tiap percobaan, supaya sisa percobaan lama diabaikan. */
interface Signal {
  attempt: number;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  /** Dari pihak yang menjawab saat sambungan putus: yang menawarkan harus mulai lagi. */
  restart?: true;
}

interface Meter {
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode;
  samples: Uint8Array<ArrayBuffer>;
  level: number;
}

interface Peer {
  id: number;
  connection: RTCPeerConnection;
  attempt: number;
  /** Alamat yang datang sebelum tawarannya, yang harus dipasang lebih dulu. */
  waiting: RTCIceCandidateInit[];
  audio: HTMLAudioElement;
  meter: Meter | null;
  retry: ReturnType<typeof setTimeout> | undefined;
}

const WANTED_KEY = 'uh-no:voice';
const RETRY_MS = [1000, 2500, 5000, 10_000];
/** Cukup untuk suara orang, dan menghemat kuota kalau satu meja penuh ikut. */
const MAX_BITRATE = 24_000;
/** Kekerasan suara (0–1) yang dianggap bicara, dan seberapa pelan turunnya supaya tandanya tidak berkedip antar kata. */
const TALKING_LEVEL = 0.035;
const LEVEL_DECAY = 0.82;
const METER_MS = 90;

const OFF: VoiceSnapshot = { state: 'off', linking: false, talking: new Set() };

/** Browser hanya membuka mikrofon di HTTPS atau localhost. */
export function voiceSupported(): boolean {
  return 'RTCPeerConnection' in window && Boolean(navigator.mediaDevices?.getUserMedia);
}

export class Voice {
  private readonly listeners = new Set<() => void>();
  private snapshot = OFF;

  /** Pemain ingin ikut. */
  private wanted = false;
  /** Izin mikrofon sudah dijawab, jadi server boleh diberi tahu. */
  private prepared = false;
  /** Server sudah menerima. */
  private on = false;
  private roomOpen = false;
  /** Naik tiap kali dinyalakan atau dimatikan, supaya jawaban izin yang telat tidak menimpa pilihan terbaru. */
  private toggles = 0;
  private muted = false;
  private me: number | null = null;
  private others = new Set<number>();

  /** Hanya dibuka selama ada yang mendengar, supaya tanda merekam di HP mati kalau tidak perlu. */
  private mic: MediaStream | null = null;
  private micMeter: Meter | null = null;
  private micAllowed = true;
  private micChecked = false;
  private micOpening = false;

  private context: AudioContext | null = null;
  private iceServers: IceServer[] = [];
  private lastAttempt = 0;
  private readonly peers = new Map<number, Peer>();
  /** Kegagalan berturut-turut per orang, supaya jedanya makin lama. */
  private readonly failures = new Map<number, number>();
  private talking: ReadonlySet<number> = new Set();
  private stopAttending = () => {};

  constructor(private readonly send: (message: ClientMessage) => void) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getSnapshot = () => this.snapshot;

  /** Satu tombol: pertama untuk ikut, setelah itu bisukan atau bunyikan. Tanpa mikrofon, tombolnya untuk keluar. */
  press(): void {
    const { state } = this.snapshot;
    if (state === 'off') this.join(false);
    else if (state === 'listening') this.leave();
    else if (state !== 'connecting') this.setMuted(!this.muted);
  }

  leave(): void {
    localStorage.removeItem(WANTED_KEY);
    if (this.on) this.send({ type: 'voice', on: false });
    this.hangUp();
  }

  /** Dipanggil tiap kali tersambung ke room, juga setelah koneksi sempat putus. */
  roomJoined(): void {
    const first = !this.roomOpen;
    this.roomOpen = true;
    this.on = false;
    this.closePeers();
    // Yang tadinya ikut langsung masuk lagi, tapi bisu, supaya tidak ada yang terdengar tanpa sadar.
    if (first && !this.wanted && voiceSupported() && localStorage.getItem(WANTED_KEY)) this.join(true);
    else this.announce();
    this.changed();
  }

  accepted(iceServers: IceServer[]): void {
    if (!this.wanted) return this.send({ type: 'voice', on: false });
    this.iceServers = iceServers;
    this.on = true;
    this.changed();
  }

  /** Obrolannya sudah penuh. */
  rejected(): void {
    this.hangUp();
  }

  /** Sesuaikan sambungan dengan siapa saja yang sedang ikut. */
  update({ players, youId }: RoomView): void {
    const me = players.find((player) => player.id === youId)?.voice ?? null;
    if (me !== this.me) this.closePeers();
    this.me = me;
    this.others = new Set(players.flatMap(({ voice }) => (voice === null || voice === me ? [] : [voice])));
    if (!this.on || me === null) return this.changed();
    void this.syncMic();
    for (const id of [...this.peers.keys()]) if (!this.others.has(id)) this.closePeer(id);
    for (const id of this.others) if (!this.peers.has(id) && this.offersTo(id)) this.offer(id);
    this.changed();
  }

  signal(from: number, data: object): void {
    if (typeof (data as Signal).attempt === 'number') this.receive(from, data as Signal).catch(() => {});
  }

  /** Keluar bersama room-nya. Pilihannya tetap diingat. */
  dispose(): void {
    this.listeners.clear();
    this.hangUp();
    void this.context?.close().catch(() => {});
    this.context = null;
  }

  private join(startMuted: boolean): void {
    localStorage.setItem(WANTED_KEY, '1');
    this.wanted = true;
    this.muted = startMuted;
    this.micAllowed = true;
    // Dibuat saat tombol disentuh, karena hanya itu yang membuat HP mau memutar suara orang lain.
    this.context ??= new AudioContext();
    this.context.resume().catch(() => {});
    this.attend();
    this.changed();
    void this.prepare(startMuted, ++this.toggles);
  }

  private async prepare(startMuted: boolean, turn: number): Promise<void> {
    // Izin diminta sekarang, tepat setelah tombol disentuh. Yang masuk bisu baru ditanya saat membunyikan.
    const stream = startMuted ? null : await openMic();
    if (turn !== this.toggles) return stopStream(stream);
    this.micChecked ||= stream !== null;
    this.micAllowed = startMuted || stream !== null;
    this.prepared = true;
    this.keepMic(stream);
    this.announce();
    this.changed();
  }

  private announce(): void {
    if (this.wanted && this.prepared && this.roomOpen) this.send({ type: 'voice', on: true });
  }

  private setMuted(next: boolean): void {
    this.muted = next;
    this.changed();
    void this.syncMic(!next && !this.micChecked);
  }

  private hangUp(): void {
    this.toggles++;
    this.wanted = this.prepared = this.on = false;
    this.stopAttending();
    this.closePeers();
    this.releaseMic();
    this.talking = new Set();
    this.changed();
  }

  private changed(): void {
    const state: VoiceState = !this.wanted ? 'off'
      : !this.on ? 'connecting'
      : !this.micAllowed ? 'listening'
      : this.muted ? 'muted' : 'live';
    const linking = this.on && this.others.size > 0
      && ![...this.peers.values()].some((peer) => peer.connection.connectionState === 'connected');
    const { snapshot, talking } = this;
    if (snapshot.state === state && snapshot.linking === linking && snapshot.talking === talking) return;
    this.snapshot = { state, linking, talking };
    for (const listener of this.listeners) listener();
  }

  /** Yang hanya perlu jalan selama ikut obrolan. */
  private attend(): void {
    this.stopAttending();
    const over = new AbortController();
    const metering = setInterval(() => this.measure(), METER_MS);
    // HP baru mengizinkan suara setelah sentuhan, dan iPhone menghitungnya saat jari diangkat.
    for (const type of ['pointerup', 'keydown']) addEventListener(type, () => this.wake(), { capture: true, signal: over.signal });
    this.stopAttending = () => {
      over.abort();
      clearInterval(metering);
    };
  }

  private wake(): void {
    if (this.context?.state !== 'running') this.context?.resume().catch(() => {});
    for (const { audio } of this.peers.values()) if (audio.paused && audio.srcObject) audio.play().catch(() => {});
  }

  // Mikrofon

  private get micNeeded(): boolean {
    return this.on && !this.muted && this.micAllowed && this.others.size > 0;
  }

  /** `ask` membuka mikrofon walau sedang sendirian, supaya izinnya ditanyakan tepat setelah tombol disentuh. */
  private async syncMic(ask = false): Promise<void> {
    if (!this.micNeeded && !ask) return this.releaseMic();
    if (this.mic || this.micOpening) return;
    this.micOpening = true;
    const stream = await openMic();
    this.micOpening = false;
    if (stream) this.micChecked = true;
    else this.micAllowed = this.muted = false;
    this.keepMic(stream);
    this.changed();
    // Keadaannya bisa berubah selama izin ditanyakan.
    if (this.micNeeded !== (this.mic !== null)) void this.syncMic();
  }

  /** Pakai mikrofon yang baru dibuka, atau tutup lagi kalau belum ada yang mendengar. */
  private keepMic(stream: MediaStream | null): void {
    if (!stream || this.mic || !this.micNeeded) return stopStream(stream);
    this.mic = stream;
    this.micMeter = this.meterFor(stream);
    // Mikrofon bisa diambil HP, misalnya karena ada telepon. Itu dianggap bisu; membunyikan lagi akan memintanya ulang.
    stream.getAudioTracks()[0]!.onended = () => {
      if (this.mic !== stream) return;
      this.muted = true;
      this.releaseMic();
      this.changed();
    };
    this.sendMic();
  }

  private releaseMic(): void {
    if (!this.mic) return;
    stopStream(this.mic);
    this.micMeter?.source.disconnect();
    this.micMeter = this.mic = null;
    this.sendMic();
  }

  private sendMic(): void {
    for (const peer of this.peers.values()) this.attachMic(peer);
  }

  /** Mikrofon yang sedang dibuka, atau hening. Bergantinya tidak butuh kesepakatan baru. */
  private attachMic({ connection }: Peer): void {
    const line = connection.getTransceivers()[0];
    if (!line) return;
    line.direction = 'sendrecv';
    line.sender.replaceTrack(this.mic?.getAudioTracks()[0] ?? null).catch(() => {});
  }

  // Siapa yang sedang bicara

  private meterFor(stream: MediaStream): Meter | null {
    if (!this.context) return null;
    const source = this.context.createMediaStreamSource(stream);
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    return { analyser, source, samples: new Uint8Array(analyser.fftSize), level: 0 };
  }

  private measure(): void {
    const meters = [[this.me, this.micMeter] as const, ...[...this.peers.values()].map((peer) => [peer.id, peer.meter] as const)];
    const loud = meters.flatMap(([id, meter]) => (id !== null && meter && loudness(meter) > TALKING_LEVEL ? [id] : []));
    if (loud.join() === [...this.talking].join()) return;
    this.talking = new Set(loud);
    this.changed();
  }

  // Sambungan

  /** Dari dua orang, yang masuk duluan yang menawarkan, jadi tidak pernah dua-duanya. */
  private offersTo(id: number): boolean {
    return this.me !== null && this.me < id;
  }

  private tell({ id, attempt }: Peer, data: Omit<Signal, 'attempt'>): void {
    this.send({ type: 'rtc', to: id, data: { attempt, ...data } });
  }

  private closePeer(id: number): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    clearTimeout(peer.retry);
    const { connection, audio, meter } = peer;
    connection.onicecandidate = connection.ontrack = connection.onconnectionstatechange = null;
    connection.close();
    meter?.source.disconnect();
    audio.srcObject = null;
    audio.remove();
    this.peers.delete(id);
  }

  private closePeers(): void {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.failures.clear();
  }

  private createPeer(id: number, attempt: number): Peer {
    this.closePeer(id);
    const connection = new RTCPeerConnection({ iceServers: this.iceServers });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    audio.hidden = true;
    document.body.append(audio);
    const peer: Peer = { id, connection, attempt, waiting: [], audio, meter: null, retry: undefined };
    this.peers.set(id, peer);

    connection.onicecandidate = ({ candidate }) => candidate && this.tell(peer, { candidate: candidate.toJSON() });
    connection.ontrack = ({ streams, track }) => {
      const stream = streams[0] ?? new MediaStream([track]);
      audio.srcObject = stream;
      audio.play().catch(() => {});
      peer.meter?.source.disconnect();
      peer.meter = this.meterFor(stream);
    };
    connection.onconnectionstatechange = () => {
      this.changed();
      if (connection.connectionState === 'connected') {
        this.failures.delete(id);
        limitBitrate(connection);
      }
      if (connection.connectionState !== 'failed') return;
      if (this.offersTo(id)) this.retry(peer);
      else this.tell(peer, { restart: true });
    };
    return peer;
  }

  private offer(id: number): void {
    if (!this.on || !this.others.has(id)) return;
    const peer = this.createPeer(id, ++this.lastAttempt);
    peer.connection.addTransceiver('audio', { direction: 'sendrecv' });
    this.attachMic(peer);
    this.describe(peer).catch(() => this.retry(peer));
  }

  private async describe(peer: Peer): Promise<void> {
    await peer.connection.setLocalDescription();
    if (this.peers.get(peer.id) === peer) this.tell(peer, { sdp: peer.connection.localDescription!.toJSON() });
  }

  private retry(peer: Peer): void {
    if (this.peers.get(peer.id) !== peer) return;
    const failed = this.failures.get(peer.id) ?? 0;
    this.failures.set(peer.id, failed + 1);
    clearTimeout(peer.retry);
    peer.retry = setTimeout(() => this.offer(peer.id), RETRY_MS[Math.min(failed, RETRY_MS.length - 1)]);
  }

  private async receive(from: number, { attempt, sdp, candidate, restart }: Signal): Promise<void> {
    if (!this.on || !this.others.has(from)) return;
    if (sdp?.type === 'offer') {
      if (this.offersTo(from)) return;
      // Tawaran hanya dikirim saat mulai dari awal, jadi selalu menggantikan sambungan lama.
      const peer = this.createPeer(from, attempt);
      await peer.connection.setRemoteDescription(sdp);
      this.attachMic(peer);
      addWaiting(peer);
      return this.describe(peer);
    }
    const peer = this.peers.get(from);
    if (!peer || peer.attempt !== attempt) return;
    if (restart) {
      if (this.offersTo(from)) this.retry(peer);
    } else if (sdp?.type === 'answer') {
      if (peer.connection.signalingState !== 'have-local-offer') return;
      await peer.connection.setRemoteDescription(sdp);
      addWaiting(peer);
    } else if (candidate) {
      peer.waiting.push(candidate);
      if (peer.connection.remoteDescription) addWaiting(peer);
    }
  }
}

function addWaiting({ connection, waiting }: Peer): void {
  for (const candidate of waiting.splice(0)) connection.addIceCandidate(candidate).catch(() => {});
}

/** null kalau tidak ada mikrofon atau tidak diizinkan. */
function openMic(): Promise<MediaStream | null> {
  return navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .catch(() => null);
}

function stopStream(stream: MediaStream | null): void {
  for (const track of stream?.getTracks() ?? []) {
    track.onended = null;
    track.stop();
  }
}

function limitBitrate(connection: RTCPeerConnection): void {
  const sender = connection.getSenders()[0];
  const parameters = sender?.getParameters();
  if (!sender || !parameters?.encodings?.[0]) return;
  parameters.encodings[0].maxBitrate = MAX_BITRATE;
  sender.setParameters(parameters).catch(() => {});
}

function loudness(meter: Meter): number {
  meter.analyser.getByteTimeDomainData(meter.samples);
  const energy = meter.samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / meter.samples.length;
  return (meter.level = Math.max(Math.sqrt(energy), meter.level * LEVEL_DECAY));
}
