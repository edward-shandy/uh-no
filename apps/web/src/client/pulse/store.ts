import { useSyncExternalStore } from 'react';

/** Kelancaran gambar dan sambungan. Terpisah dari state room, supaya angka baru tidak merender ulang mejanya. */
interface PulseState {
  /** Ditampilkan atau tidak; pilihan pemain di menu. */
  on: boolean;
  /** Gambar per detik saat meja bergerak. null kalau tidak ada meja 3D atau belum ada yang bergerak. */
  fps: number | null;
  /** Waktu bolak-balik ke server dalam milidetik. null selama belum tersambung. */
  ping: number | null;
}

export type Health = 'good' | 'fair' | 'poor';

/** Game kartu tidak butuh reaksi cepat: baru terasa telat jauh di atas 150 ms. */
export const pingHealth = (ms: number): Health => (ms < 150 ? 'good' : ms < 350 ? 'fair' : 'poor');
export const fpsHealth = (fps: number): Health => (fps >= 50 ? 'good' : fps >= 28 ? 'fair' : 'poor');

const OFF_KEY = 'uh-no:pulse-off';

let state: PulseState = { on: localStorage.getItem(OFF_KEY) === null, fps: null, ping: null };
const listeners = new Set<() => void>();

function update(change: Partial<PulseState>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

export const setFps = (fps: number | null): void => update({ fps });
export const setPing = (ping: number | null): void => update({ ping });
export function showPulse(on: boolean): void {
  if (on) localStorage.removeItem(OFF_KEY);
  else localStorage.setItem(OFF_KEY, '1');
  update({ on });
}

export function usePulse(): PulseState {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => state);
}
