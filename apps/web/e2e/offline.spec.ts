import { devices, expect, test, type Page } from '@playwright/test';

const { defaultBrowserType: _, ...phone } = devices['iPhone SE (3rd gen)'];
test.use(phone);

const over = (page: Page) => page.getByRole('heading', { name: /(menang|juara)!$/ });

/** Satu langkah kalau sedang giliran kita. Bot bisa menyela di antaranya, jadi klik yang keduluan diabaikan. */
async function step(page: Page): Promise<void> {
  const quick = { timeout: 700 };
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click(quick).catch(() => {});
  if (await page.getByRole('button', { name: 'Siap!' }).isVisible()) return click('Siap!');
  if (!(await page.getByRole('heading', { name: 'Giliranmu!' }).isVisible())) return page.waitForTimeout(60);
  if (await page.locator('.hand-card:enabled').count()) {
    await page.locator('.hand-card:enabled').first().click(quick).catch(() => {});
    if (await page.getByRole('dialog').isVisible()) await page.getByRole('dialog').getByRole('button', { name: 'Sayur' }).click(quick).catch(() => {});
    return;
  }
  await click((await page.getByRole('button', { name: 'Simpan kartu' }).isVisible()) ? 'Simpan kartu' : 'Ambil kartu');
}

test('tanpa internet: buka dari alamat biasa, main lawan bot sampai tamat, dan lanjut setelah refresh', async ({ page, context }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));

  await context.setOffline(true);
  await page.goto('/');
  await page.getByRole('button', { name: 'Main lawan bot' }).click();
  await page.getByRole('radio', { name: 'Mudah' }).click();
  await page.getByRole('button', { name: 'Kurangi bot' }).click();
  await page.getByRole('button', { name: 'Mulai lawan 2 bot' }).click();
  await expect(page.locator('.board3d canvas')).toBeVisible();
  await expect(page.locator('.opponent')).toHaveCount(2);
  await expect(page.getByRole('timer')).toHaveCount(0);

  // Pemain duduk pertama, jadi setelah refresh bot belum mengubah apa-apa.
  const cards = () => page.locator('.hand-card').evaluateAll((all) => all.map((card) => card.getAttribute('aria-label')));
  const before = await cards();
  expect(before).toHaveLength(7);
  await page.reload();
  await expect(page.locator('.hand-card')).toHaveCount(7);
  expect(await cards()).toEqual(before);

  while (!(await over(page).isVisible())) await step(page);
  await page.getByRole('button', { name: /Ronde berikutnya|Main dari awal/ }).click();
  await expect(page.locator('.opponent')).toHaveCount(2);

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Ke halaman awal' }).click();
  await page.getByRole('button', { name: 'Lanjut lawan bot' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Ulang dari awal' }).click();
  await expect(page.getByRole('heading', { name: 'Main lawan bot' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('tanpa internet: bikin room memberi tahu bahwa bot tetap bisa', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await context.setOffline(true);
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(page.getByRole('alert')).toContainText('main lawan bot dulu');
});

test('meja lawan 9 bot dan main otomatis muat di HP kecil', async ({ page }) => {
  await page.goto('/bot');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Tambah bot' }).click();
  await expect(page.getByRole('button', { name: 'Tambah bot' })).toBeDisabled();
  await page.getByRole('button', { name: 'Mulai lawan 9 bot' }).click();
  await expect(page.locator('.board3d .opponent')).toHaveCount(9);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Main otomatis' }).click();
  await page.getByRole('button', { name: 'Tutup' }).click();
  await expect(page.getByRole('button', { name: 'Aku balik' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.hand-card').first()).toBeInViewport({ ratio: 1 });
});

test('jam perangkat yang sedang dikoreksi tidak membuat bot berhenti', async ({ page }) => {
  // Jam yang melambat membuat timer berbunyi sedikit sebelum waktunya menurut Date.now().
  await page.addInitScript(() => {
    const start = Date.now();
    Date.now = () => Math.floor(start + performance.now() * 0.99);
  });
  await page.goto('/bot');
  await page.getByRole('button', { name: 'Mulai lawan 3 bot' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Main otomatis' }).click();
  await page.getByRole('button', { name: 'Tutup' }).click();
  const turn = () => page.locator('.mine h2').textContent();
  for (let moves = 0; moves < 5; moves++) {
    const before = await turn();
    await expect.poll(turn, { timeout: 8000 }).not.toBe(before);
  }
});
