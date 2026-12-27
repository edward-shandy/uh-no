import type { Card, Color } from '@uh-no/rules';

/** Bentuk dan ukuran gambar kartu dalam kotak 100×140. Dipakai bersama oleh SVG (CardFace) dan tekstur meja 3D (cardTexture). */

/** Balon ucapan "Uh No!" dalam kotak 100×100: lambang di tengah kartu, logo, dan halaman depan. */
export const BUBBLE = 'M50 3C80 3 98 19 98 44S80 85 50 85c-4.6 0-9-.4-13-1.2L15 99l4.5-21C8.5 70 2 58.5 2 44 2 19 20 3 50 3Z';
/** Titik temu empat warna di dalam balon. */
export const BUBBLE_CENTER = { x: 52, y: 46 };
/** Balon di kartu: miring dan sedikit lebih kecil dari lebar kartu. */
export const BUBBLE_ON_CARD = { x: 50, y: 74, degrees: -9, scale: 0.87 };
/** Urutan: kiri atas, kanan atas, kiri bawah, kanan bawah. */
export const FOUR_COLORS = ['red', 'blue', 'green', 'yellow'] as const satisfies readonly Color[];

/** Tiap warna punya bentuk sendiri, supaya bisa dibedakan tanpa melihat warnanya. Kotaknya 24×24. */
export const COLOR_SHAPES: Record<Color, string> = {
  // Hati
  red: 'M12 21C5 16 2 12.2 2 8.3 2 5.3 4.2 3 7.1 3c2 0 3.8 1.1 4.9 2.9C13.1 4.1 14.9 3 16.9 3 19.8 3 22 5.3 22 8.3c0 3.9-3 7.7-10 12.7Z',
  // Bintang
  yellow: 'M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7L12 17.7l-6.3 3.4 1.3-7L1.8 9.2l7.1-.9Z',
  // Daun
  green: 'M3.5 21C1.8 9 8.5 2.5 21.5 2.5 22 15 15.5 21.8 7 20.3L13 11.5Z',
  // Tetes air
  blue: 'M12 1.5c4.3 5.5 7.5 9 7.5 13.2a7.5 7.5 0 0 1-15 0C4.5 10.5 7.7 7 12 1.5Z',
};

/** Lambang kartu: teks, atau garis dalam kotak balon. */
export function cardSymbol(card: Card): { text: string } | { lines: string } | null {
  switch (card.kind) {
    case 'number':
      return { text: String(card.value) };
    case 'draw2':
      return { text: '+2' };
    case 'wild4':
      return { text: '+4' };
    case 'skip':
      return { lines: 'M50 19a25 25 0 1 0 .01 0ZM32.5 61.5 67.5 26.5' };
    case 'reverse':
      return { lines: 'M24 31h42M53 17.5 66.5 31 53 44.5M76 57H34M47 43.5 33.5 57 47 70.5' };
    case 'wild':
      return null;
  }
}
