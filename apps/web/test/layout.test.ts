import { describe, expect, it } from 'vitest';
import { AVATAR_SIZE, AVATAR_TOP, CARD, TABLE, computeLayout, sightAt, type Frame, type Label } from '../src/client/board/layout.ts';

/** Satu satuan di meja 3D = 30 cm. */
const CM = 30;

const SCREENS: Record<string, { frame: Frame; handCard: number }> = {
  laptop: { frame: { width: 1440, height: 386, left: 0, top: 12, screenWidth: 1440, screenHeight: 810 }, handCard: 0.155 * 810 },
  HP: { frame: { width: 390, height: 450, left: 0, top: 12, screenWidth: 390, screenHeight: 844 }, handCard: 0.135 * 844 },
  'HP kecil': { frame: { width: 375, height: 336, left: 0, top: 12, screenWidth: 375, screenHeight: 667 }, handCard: 0.135 * 667 },
  'HP miring': { frame: { width: 844, height: 184, left: 0, top: 12, screenWidth: 844, screenHeight: 390 }, handCard: 0.18 * 390 },
};

it.each(Object.entries(SCREENS))('kamu melihat meja sambil duduk, bukan berdiri: %s', (_, { frame }) => {
  const { camera: { position: [, eye, away], pitch, focal, center }, seats } = computeLayout(9, frame);
  // Matamu setinggi kepala lawan yang juga duduk, dan tidak jauh di belakang tepi meja.
  const crown = AVATAR_TOP * AVATAR_SIZE + seats[0]!.position[1];
  expect(Math.abs(eye - crown) * CM).toBeLessThan(8);
  expect((away - TABLE.rz) * CM).toBeLessThan(20);
  // Tepi meja ada di depan badanmu, jadi lantai di baliknya baru terlihat di dekat atau di bawah tepi layar.
  const down = Math.atan2(eye + 0.1, away - TABLE.rz) - pitch;
  expect(frame.top + center.y + Math.tan(down) * focal).toBeGreaterThan(frame.screenHeight);
});

describe.each(Object.entries(SCREENS))('ukuran di meja 3D seperti aslinya: %s', (_, { frame, handCard }) => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('%i lawan', (count) => {
    const { camera, piles, seats, cardWidth } = computeLayout(count, frame);

    // Kartu yang sama besar, jadi jarak kartu di tangan = lebar aslinya × focal ÷ lebarnya di layar.
    const hand = (CARD.width * camera.focal * CM) / handCard;
    const pile = Math.hypot(...camera.position.map((value, i) => value - piles.draw[i]!)) * CM;
    expect(hand).toBeGreaterThan(20);
    expect(hand).toBeLessThan(50);
    expect(pile).toBeGreaterThan(85);
    expect(pile).toBeLessThan(125);
    expect(cardWidth / handCard).toBeCloseTo(hand / pile, 1);

    // Jarak ke orang di sebelahnya sama di sekeliling meja, termasuk ke tempatmu.
    const places = [...seats.map(({ position }) => position), [0, seats[0]!.position[1], 2.62] as const];
    const apart = places.map((place, i) => Math.hypot(...place.map((value, k) => value - places[(i + 1) % places.length]![k]!)));
    expect(Math.min(...apart) * CM).toBeGreaterThan(50);
    expect(Math.min(...apart)).toBeGreaterThan(1.3 * AVATAR_SIZE);
    if (count > 4) expect(Math.max(...apart) / Math.min(...apart)).toBeLessThan(1.2);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('%i lawan: menoleh ke mana pun, semua label terbaca, dan semua orang bisa dilihat', (count) => {
    const layout = computeLayout(count, frame);
    const seen = new Set<number>();
    const box = ({ x, y, maxWidth: width }: Label) => ({ left: x - width / 2, width, y });
    for (let step = -40; step <= 40; step++) {
      const { labels } = sightAt(layout, (layout.maxYaw * step) / 40);
      labels.forEach((label, i) => {
        if (label.edge) return;
        seen.add(i);
        const a = box(label);
        expect(a.left).toBeGreaterThanOrEqual(-0.5);
        expect(a.left + a.width).toBeLessThanOrEqual(frame.width + 0.5);
        expect(a.width).toBeGreaterThanOrEqual(50);
        for (const other of labels.slice(i + 1)) {
          if (other.edge) continue;
          const b = box(other);
          const touching = Math.abs(a.y - b.y) < 27 && a.left < b.left + b.width && b.left < a.left + a.width;
          expect(touching, `label ${i} dan label sesudahnya, menoleh ${step}/40`).toBe(false);
        }
      });
    }
    expect(seen.size).toBe(count);
  });
});
