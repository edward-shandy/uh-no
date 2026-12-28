import { expect, test, type Browser, type Page } from '@playwright/test';

// Mikrofon tiruan Chrome berbunyi "bip" terus-menerus, jadi suara yang sampai bisa diukur.
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

async function join(browser: Browser, name: string, code?: string, { mic = true } = {}): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  if (!mic) await page.addInitScript(() => (navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('Ditolak'))));
  await page.goto(code ? `/${code}` : '/create');
  await page.getByLabel('Namamu').fill(name);
  await page.getByRole('button', { name: code ? 'Gabung' : 'Bikin room baru' }).click();
  await expect(page.locator('.players')).toContainText(name);
  return page;
}
const codeOf = (page: Page) => new URL(page.url()).pathname.slice(1);
const mark = (page: Page, name: string) => page.locator('.players li', { hasText: name }).locator('.voice-mark');
const joinCall = (page: Page) => page.getByRole('button', { name: 'Gabung obrolan suara' }).click();
const TALKING = /talking/;
const LINK_TIME = { timeout: 15_000 };

test('tiga orang saling mendengar; yang bisu tidak terdengar, dan yang keluar hilang dari obrolan', async ({ browser }) => {
  const ani = await join(browser, 'Ani');
  const budi = await join(browser, 'Budi', codeOf(ani));
  const cici = await join(browser, 'Cici', codeOf(ani));
  for (const page of [ani, budi, cici]) await joinCall(page);
  for (const [listener, others] of [[ani, ['Budi', 'Cici']], [budi, ['Ani', 'Cici']], [cici, ['Ani', 'Budi']]] as const) {
    for (const name of others) await expect(mark(listener, name)).toHaveClass(TALKING, LINK_TIME);
  }

  await budi.getByRole('button', { name: 'Bisukan mikrofon' }).click();
  // Bip-nya sekitar sekali per detik, jadi bisunya benar kalau heningnya bertahan jauh lebih lama dari itu.
  // Bip yang sudah telanjur terkirim boleh datang belakangan.
  await ani.evaluate(() => {
    const quiet = window as unknown as { since: number };
    quiet.since = performance.now();
    const budi = [...document.querySelectorAll('.players li')].find((item) => item.textContent!.includes('Budi'))!;
    setInterval(() => budi.querySelector('.talking') && (quiet.since = performance.now()), 40);
  });
  await expect.poll(() => ani.evaluate(() => performance.now() - (window as unknown as { since: number }).since), { timeout: 12_000 }).toBeGreaterThan(3000);
  await expect(mark(ani, 'Cici')).toHaveClass(TALKING);
  await budi.getByRole('button', { name: 'Bunyikan mikrofon' }).click();
  await expect(mark(ani, 'Budi')).toHaveClass(TALKING);

  await cici.getByRole('button', { name: 'Menu' }).click();
  await cici.getByRole('button', { name: 'Keluar dari obrolan suara' }).click();
  await expect(mark(ani, 'Cici')).toHaveCount(0);
  await expect(mark(ani, 'Budi')).toHaveClass(TALKING);
});

test('refresh: masuk obrolan lagi dalam keadaan bisu, lalu tersambung lagi', async ({ browser }) => {
  const ani = await join(browser, 'Ani');
  const budi = await join(browser, 'Budi', codeOf(ani));
  await joinCall(ani);
  await joinCall(budi);
  await expect(mark(ani, 'Budi')).toHaveClass(TALKING, LINK_TIME);
  await budi.reload();
  const unmute = budi.getByRole('button', { name: 'Bunyikan mikrofon' });
  await expect(unmute).toBeVisible();
  await expect(mark(ani, 'Budi')).toHaveCount(1);
  await unmute.click();
  await expect(mark(ani, 'Budi')).toHaveClass(TALKING, LINK_TIME);
  await expect(mark(budi, 'Ani')).toHaveClass(TALKING, LINK_TIME);
});

test('mikrofon ditolak: tetap bisa mendengar', async ({ browser }) => {
  const ani = await join(browser, 'Ani');
  const budi = await join(browser, 'Budi', codeOf(ani), { mic: false });
  await joinCall(ani);
  await joinCall(budi);
  await expect(budi.getByText('Hanya mendengar')).toBeVisible(LINK_TIME);
  await expect(mark(budi, 'Ani')).toHaveClass(TALKING, LINK_TIME);
  await expect(mark(ani, 'Budi')).not.toHaveClass(TALKING);
});
