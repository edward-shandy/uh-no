import { expect, test } from '@playwright/test';

// Seperti orang yang baru pertama kali datang.
test.use({ storageState: { cookies: [], origins: [] } });

/** Kode, nama di daftar bahasa, dan tulisan tombol pertama di halaman depan. */
const LANGUAGES = [
  ['ja', '日本語', 'ルームを作る'],
  ['zh', '简体中文', '创建房间'],
  ['es', 'Español', 'Crear una sala'],
  ['id', 'Bahasa Indonesia', 'Bikin room'],
  ['en', 'English', 'Create a room'],
] as const;

test('awalnya bahasa Inggris, dan bahasa yang dipilih dipakai di semua halaman', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Create a room' })).toBeVisible();

  for (const [code, name, create] of LANGUAGES) {
    await page.locator('.language').click();
    await page.getByRole('dialog').getByRole('button', { name }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.getByRole('button', { name: create })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('mengganti bahasa dari menu di tengah permainan tidak menghilangkan permainannya', async ({ page }) => {
  await page.goto('/bots');
  await page.getByRole('button', { name: 'Start against 3 bots' }).click();
  await expect(page.getByRole('heading', { name: 'Your turn!' })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Language/ }).click();
  await page.getByRole('button', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { name: '¡Tu turno!' })).toBeVisible();
  await expect(page.locator('.hand-card')).toHaveCount(7);
});
