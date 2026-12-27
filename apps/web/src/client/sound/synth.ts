import type { SoundName } from './cues.ts';

/** Semua suara dibuat langsung dengan Web Audio, jadi tidak ada file yang perlu diunduh. */

interface Tone {
  type?: OscillatorType;
  from: number;
  /** Nada akhir kalau meluncur. */
  to?: number;
  at?: number;
  length: number;
  gain: number;
}

interface Noise {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  at?: number;
  length: number;
  gain: number;
  /** Lama suara membesar; 0 berarti langsung keras. */
  attack?: number;
}

const card = (at = 0, gain = 0.5): Noise => ({ filter: 'bandpass', from: 2400, to: 900, at, length: 0.07, gain });
const swish = (at = 0): Noise => ({ filter: 'bandpass', from: 1200, to: 4200, at, length: 0.13, gain: 0.9, attack: 0.04 });

const SOUNDS: Record<SoundName, { tones?: Tone[]; noises?: Noise[] }> = {
  start: { noises: [0, 0.09, 0.18, 0.27, 0.36].map(swish) },
  turn: { tones: [{ from: 660, length: 0.14, gain: 0.3 }, { from: 880, at: 0.1, length: 0.28, gain: 0.3 }] },
  tick: { tones: [{ type: 'square', from: 1100, length: 0.05, gain: 0.16 }] },
  play: { noises: [card()], tones: [{ from: 190, to: 90, length: 0.09, gain: 0.45 }] },
  jumpIn: {
    noises: [card(), card(0.07)],
    tones: [{ type: 'triangle', from: 520, to: 1040, length: 0.16, gain: 0.35 }, { from: 190, to: 90, at: 0.07, length: 0.09, gain: 0.45 }],
  },
  draw: { noises: [swish()] },
  penalty: {
    noises: [swish(), swish(0.1)],
    tones: [{ type: 'sawtooth', from: 330, to: 165, at: 0.05, length: 0.35, gain: 0.26 }],
  },
  ready: { tones: [523, 659, 784].map((from, i) => ({ type: 'triangle', from, at: i * 0.07, length: 0.16, gain: 0.32 })) },
  caught: { tones: [{ type: 'square', from: 392, length: 0.13, gain: 0.2 }, { type: 'square', from: 277, at: 0.14, length: 0.26, gain: 0.2 }] },
  timeout: { tones: [{ type: 'sawtooth', from: 140, to: 110, length: 0.28, gain: 0.28 }] },
  win: { tones: [523, 659, 784, 1047].map((from, i) => ({ type: 'triangle', from, at: i * 0.12, length: i === 3 ? 0.6 : 0.2, gain: 0.35 })) },
  over: { tones: [{ type: 'triangle', from: 440, length: 0.25, gain: 0.28 }, { type: 'triangle', from: 349, at: 0.2, length: 0.45, gain: 0.28 }] },
  tomato: {
    noises: [{ filter: 'lowpass', from: 1600, to: 200, length: 0.22, gain: 0.7 }],
    tones: [{ from: 240, to: 60, length: 0.16, gain: 0.5 }],
  },
  smoke: { noises: [{ filter: 'highpass', from: 2500, to: 5000, length: 1.1, gain: 0.22, attack: 0.15 }] },
  // Terompet suporter: satu tiupan pendek, lalu satu panjang.
  horn: { tones: [{ at: 0, length: 0.16 }, { at: 0.2, length: 0.7 }].flatMap((toot) => [220, 330, 440].map((to) => ({ ...toot, type: 'sawtooth', from: to * 0.92, to, gain: 0.13 }))) },
};

const FADE_IN = 0.005;

/** Jadwalkan satu suara mulai dari waktu `start` di jam milik context. */
export function schedule(context: BaseAudioContext, output: AudioNode, name: SoundName, start: number): void {
  const { tones = [], noises = [] } = SOUNDS[name];
  for (const { type = 'sine', from, to, at = 0, length, gain } of tones) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    sweep(oscillator.frequency, from, to, start + at, length);
    oscillator.connect(envelope(context, output, start + at, length, gain, FADE_IN));
    oscillator.start(start + at);
    oscillator.stop(start + at + length);
  }
  for (const { filter: type, from, to, at = 0, length, gain, attack = FADE_IN } of noises) {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(context);
    const filter = context.createBiquadFilter();
    filter.type = type;
    sweep(filter.frequency, from, to, start + at, length);
    source.connect(filter).connect(envelope(context, output, start + at, length, gain, attack));
    source.start(start + at, 0, length);
  }
}

function sweep(param: AudioParam, from: number, to: number | undefined, at: number, length: number): void {
  param.setValueAtTime(from, at);
  if (to !== undefined) param.exponentialRampToValueAtTime(to, at + length);
}

function envelope(context: BaseAudioContext, output: AudioNode, at: number, length: number, gain: number, attack: number): GainNode {
  const node = context.createGain();
  node.gain.setValueAtTime(0.0001, at);
  node.gain.exponentialRampToValueAtTime(gain, at + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, at + length);
  node.connect(output);
  return node;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
const NOISE_SECONDS = 1.2;

function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, Math.ceil(NOISE_SECONDS * context.sampleRate), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noises.set(context, buffer);
  }
  return buffer;
}
