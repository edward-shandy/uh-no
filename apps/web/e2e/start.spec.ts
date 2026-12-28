import { expect, test } from '@playwright/test';

const DOORS = { 'Bikin room': '/create', Gabung: '/join', 'Lawan bot': '/bots', 'Cara main': '/how-to-play' };

for (const [device, viewport] of Object.entries({
  'HP kecil': { width: 360, height: 640 },
  'HP miring': { width: 667, height: 375 },
  laptop: { width: 1440, height: 810 },
})) {
  test(`halaman depan di ${device}: tulisan tiap pintu terbaca utuh dan membuka halamannya`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    // Biasanya sentuhan menembus logo. Di sini tidak, supaya ketahuan kalau logonya menutupi tulisan.
    const logo = page.locator('.home-logo');
    await logo.evaluate((element) => (element as HTMLElement).style.setProperty('pointer-events', 'auto', 'important'));
    const hidden = await page.locator('.door').evaluateAll((doors) => doors.flatMap((door) => {
      const words = document.createRange();
      words.selectNodeContents(door.querySelector('.door-label')!);
      const corners = [...words.getClientRects()].flatMap(({ left, right, top, bottom }) =>
        [left + 1, right - 1].flatMap((x) => [top + 3, bottom - 3].map((y) => ({ x, y }))));
      const isSeen = ({ x, y }: { x: number; y: number }) =>
        document.elementsFromPoint(x, y).find((element) => element.matches('path, .door, .door *, .button'))?.closest('.door') === door;
      return corners.every(isSeen) ? [] : [door.textContent];
    }));
    expect(hidden).toEqual([]);
    await logo.evaluate((element) => (element as HTMLElement).style.removeProperty('pointer-events'));

    for (const [title, path] of Object.entries(DOORS)) {
      await page.getByText(title).click();
      await expect(page).toHaveURL(path);
      await page.getByRole('button', { name: 'Kembali' }).click();
      await expect(page).toHaveURL('/');
    }
  });
}

test('di HP kecil, formulir bikin room dan gabung muat tanpa menggeser layar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const path of ['/create', '/join', '/bots']) {
    await page.goto(path);
    await expect(page.locator('.button.play')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), path).toBeLessThanOrEqual(0);
  }
});
