import type { Locator } from '@playwright/test';

export interface Visible {
  /** Tengah-tengah bagian yang terlihat, dihitung dari sudut kiri atas kartunya. */
  position: { x: number; y: number };
  /** Luas bagian yang terlihat, dalam piksel persegi. */
  area: number;
}

/** Kartu di kipas saling menutupi. Ini bagian yang benar-benar bisa disentuh, setelah kipasnya diam. */
export async function visiblePart(card: Locator, options?: { timeout: number }): Promise<Visible | null> {
  return card.evaluate(async (button) => {
    await Promise.allSettled(button.closest('.hand')!.getAnimations({ subtree: true }).map((animation) => animation.finished));
    const STEP = 3;
    const box = button.getBoundingClientRect();
    const seen: { x: number; y: number }[] = [];
    for (let x = 1; x < box.width; x += STEP) {
      for (let y = 1; y < box.height; y += STEP) {
        if (document.elementFromPoint(box.x + x, box.y + y)?.closest('button') === button) seen.push({ x, y });
      }
    }
    if (seen.length === 0) return null;
    const middle = { x: seen.reduce((sum, { x }) => sum + x, 0) / seen.length, y: seen.reduce((sum, { y }) => sum + y, 0) / seen.length };
    const away = (point: { x: number; y: number }) => Math.hypot(point.x - middle.x, point.y - middle.y);
    return { position: seen.reduce((best, point) => (away(point) < away(best) ? point : best)), area: seen.length * STEP * STEP };
  }, undefined, options);
}

export async function tapCard(card: Locator, options?: { timeout: number }): Promise<void> {
  const visible = await visiblePart(card, options);
  await card.click({ ...options, ...(visible && { position: visible.position }) });
}
