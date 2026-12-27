/** Kipas kartu di tangan. Semua panjang dalam satuan lebar kartu. */

const CARD_HEIGHT = 1.4;
/** Selebar ini tiap kartu tetap terlihat di balik kartu sesudahnya, supaya angka di sudutnya terbaca. */
const STRIP = 0.27;
/** Tinggi angka itu dari bawah kartu. */
const STRIP_AT = 1.1;
const MAX_STEP = 10;
const MAX_SPREAD = 76;
/** Kartu yang bisa dibuang mendapat jarak lebih besar, supaya gampang disentuh di HP. */
const PLAYABLE_ROOM = 1.7;

export interface Fan {
  /** Kemiringan tiap kartu, dalam derajat. */
  angles: number[];
  /** Jarak dari bawah kartu ke titik putarnya. */
  pivot: number;
  /** Lebar seluruh kipas. */
  width: number;
}

/** `playable`: untuk tiap kartu dari kiri ke kanan, apakah sekarang bisa dibuang. */
export function fanOf(playable: readonly boolean[]): Fan {
  const gaps = Math.max(playable.length - 1, 1);
  const spread = Math.min(gaps * MAX_STEP, MAX_SPREAD);
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const pivot = STRIP / radians(spread / gaps) - STRIP_AT;
  const side = radians(playable.length > 1 ? spread / 2 : 0);

  const room = playable.map((can) => (can ? PLAYABLE_ROOM : 1));
  const total = room.slice(0, -1).reduce((sum, size) => sum + size, 0);
  let before = 0;
  const angles = room.map((size) => {
    const angle = total > 0 ? (before / total - 0.5) * spread : 0;
    before += size;
    return angle;
  });
  return { angles, pivot, width: 2 * (pivot + CARD_HEIGHT) * Math.sin(side) + Math.cos(side) };
}
