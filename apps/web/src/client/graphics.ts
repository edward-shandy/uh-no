import { useSyncExternalStore } from 'react';

/** Seberapa halus meja digambar. `2d` adalah tingkat paling ringan. */
export const GRADES = ['high', 'medium', 'low', '2d'] as const;
export type Grade = (typeof GRADES)[number];
export type Graphics = 'auto' | Grade;

/** Piksel layar per piksel CSS, paling banyak. */
export const PIXEL_RATIO: Record<Exclude<Grade, '2d'>, number> = { high: 2, medium: 1.5, low: 1 };

/** Tanpa WebGL 2, meja selalu 2D. */
export const supports3D = (() => {
  let answer: boolean | undefined;
  return () => (answer ??= document.createElement('canvas').getContext('webgl2') !== null);
})();

const CHOICE_KEY = 'uh-no:graphics';
const FOUND_KEY = 'uh-no:graphics-auto';
/** Hasil mode otomatis hanya disimpan selama ini: bisa jadi HP-nya cuma sedang panas atau sibuk. */
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

export interface GraphicsState {
  choice: Graphics;
  /** Yang dipakai sekarang. */
  grade: Grade;
  /** Baru saja diturunkan ke 2D oleh mode otomatis. */
  droppedTo2D: boolean;
}

const isGrade = (value: unknown): value is Grade => GRADES.includes(value as Grade);

/** Titik mulai di perangkat yang belum dikenal. Hanya Chrome dan sejenisnya yang memberi tahu besar memorinya. */
function firstGuess(): Grade {
  const { deviceMemory } = navigator as { deviceMemory?: number };
  return deviceMemory !== undefined && deviceMemory <= 2 ? 'medium' : 'high';
}

function remembered(now: number): Grade {
  const [grade, savedAt] = (localStorage.getItem(FOUND_KEY) ?? '').split('@');
  return isGrade(grade) && now - Number(savedAt) < KEEP_MS ? grade : firstGuess();
}

export function loadGraphics(now: number): GraphicsState {
  const saved = localStorage.getItem(CHOICE_KEY);
  return isGrade(saved)
    ? { choice: saved, grade: saved, droppedTo2D: false }
    : { choice: 'auto', grade: remembered(now), droppedTo2D: false };
}

let state = loadGraphics(Date.now());
const listeners = new Set<() => void>();

function update(next: GraphicsState): void {
  state = next;
  for (const listener of listeners) listener();
}

/** Pilihan pemain. Memilih `auto` lagi mengukur perangkatnya dari awal. */
export function chooseGraphics(choice: Graphics): void {
  if (choice === 'auto') {
    localStorage.removeItem(CHOICE_KEY);
    localStorage.removeItem(FOUND_KEY);
  } else {
    localStorage.setItem(CHOICE_KEY, choice);
  }
  update({ choice, grade: choice === 'auto' ? firstGuess() : choice, droppedTo2D: false });
}

/** Animasinya tersendat. Yang memilih sendiri tidak pernah diubah; `far` berarti sangat lambat, jadi langsung turun dua. */
export function stepDown(far: boolean, now = Date.now()): void {
  if (state.choice !== 'auto' || state.grade === '2d') return;
  const grade = GRADES[Math.min(GRADES.indexOf(state.grade) + (far ? 2 : 1), GRADES.length - 1)]!;
  localStorage.setItem(FOUND_KEY, `${grade}@${now}`);
  update({ choice: 'auto', grade, droppedTo2D: grade === '2d' });
}

export function useGraphics(): GraphicsState {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => state);
}
