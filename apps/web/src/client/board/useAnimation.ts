import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let moving = false;
/** Apakah gambar sebelumnya di tengah animasi. Kalau tidak, jeda sebelum gambar ini cuma meja yang diam. */
export function wasMoving(): boolean {
  const answer = moving;
  moving = false;
  return answer;
}

/**
 * Jalankan `apply(0..1)` sekali tiap `trigger` berubah. Kanvas hanya digambar ulang selama ada
 * animasi yang jalan, jadi saat meja diam HP tidak bekerja sama sekali.
 */
export function useAnimation(
  trigger: unknown,
  { duration, delay = 0 }: { duration: number; delay?: number },
  apply: (progress: number) => void,
): void {
  const invalidate = useThree((state) => state.invalidate);
  const startedAt = useRef<number | null>(null);
  const progress = useRef(0);

  useLayoutEffect(() => {
    startedAt.current = null;
    progress.current = reducedMotion.matches ? 1 : 0;
  }, [trigger]);

  // Tiap render: posisi bisa berubah karena layar diputar atau pemain bertambah.
  useLayoutEffect(() => {
    apply(progress.current);
    invalidate();
  });

  useFrame(() => {
    if (progress.current >= 1) return;
    const now = performance.now();
    startedAt.current ??= now;
    progress.current = Math.min(Math.max((now - startedAt.current - delay) / duration, 0), 1);
    apply(progress.current);
    moving = true;
    invalidate();
  });
}

export function easeOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
