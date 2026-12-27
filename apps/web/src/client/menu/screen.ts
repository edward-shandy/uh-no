import { useSyncExternalStore } from 'react';

/** Layar penuh dan pemasangan di layar utama. Browser iPhone tidak punya keduanya, jadi di sana dijelaskan caranya. */

type InstallPrompt = Event & { prompt(): Promise<unknown>; userChoice: Promise<unknown> };

let installPrompt: InstallPrompt | null = null;
let version = 0;
const listeners = new Set<() => void>();
function changed(): void {
  version++;
  for (const listener of listeners) listener();
}

/** Harus dipanggil sebelum halaman selesai dimuat, karena tawarannya hanya datang sekali. */
export function watchScreen(): void {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event as InstallPrompt;
    changed();
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    changed();
  });
  document.addEventListener('fullscreenchange', changed);
}

const isInstalled = () =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isTouch = () => matchMedia('(pointer: coarse)').matches;
/** iPad mengaku sebagai Mac, tapi Mac tidak punya layar sentuh. */
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function useScreen() {
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => version);
  const isFull = document.fullscreenElement !== null;
  return {
    isFull,
    canFill: document.fullscreenEnabled && (isFull || !isInstalled()),
    canInstall: !isInstalled() && (installPrompt !== null || isTouch()),
  };
}

export function toggleFull(): void {
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  change.catch(() => {});
}

/** false kalau browser ini tidak punya tawaran pemasangan sendiri, jadi caranya harus dijelaskan. */
export async function install(): Promise<boolean> {
  const prompt = installPrompt;
  if (!prompt) return false;
  // Hanya bisa dipakai sekali; browser mengirim yang baru kalau pemain menolak.
  installPrompt = null;
  await prompt.prompt();
  await prompt.userChoice;
  changed();
  return true;
}
