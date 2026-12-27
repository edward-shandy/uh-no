import { useSyncExternalStore } from 'react';
import type { SoundName } from './cues.ts';
import { schedule } from './synth.ts';

const MUTED_KEY = 'uh-no:muted';
/** Jarak antar suara yang datang bersamaan, supaya tidak menumpuk jadi satu. */
const GAP_SECONDS = 0.12;

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let muted = localStorage.getItem(MUTED_KEY) !== null;
const listeners = new Set<() => void>();

/**
 * Browser baru mengizinkan suara setelah layar disentuh, dan iPhone menghentikannya lagi
 * tiap kali pindah aplikasi. Jadi tiap sentuhan dicek ulang.
 */
export function unlockSoundOnTouch(): void {
  for (const type of ['pointerup', 'keydown']) addEventListener(type, unlock, { capture: true });
}

function unlock(): void {
  if (muted) return;
  if (!context) {
    context = new AudioContext();
    // Penahan supaya beberapa suara sekaligus tidak pecah.
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    output = limiter;
  }
  if (context.state !== 'running') void context.resume().catch(() => {});
}

export function play(...names: SoundName[]): void {
  // Sebelum diizinkan, suara dilewati saja; kalau dijadwalkan, semuanya berbunyi sekaligus nanti.
  if (muted || !context || !output || context.state !== 'running' || document.hidden) return;
  for (const [i, name] of names.entries()) schedule(context, output, name, context.currentTime + i * GAP_SECONDS);
}

function setMuted(next: boolean): void {
  muted = next;
  if (muted) localStorage.setItem(MUTED_KEY, '1');
  else localStorage.removeItem(MUTED_KEY);
  // Potong suara yang sedang berbunyi.
  if (muted) void context?.suspend().catch(() => {});
  else unlock();
  for (const listener of listeners) listener();
}

export function useMuted(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => muted);
  return [value, setMuted];
}
