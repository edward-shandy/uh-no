import { devices, expect, test, type Browser, type Page } from '@playwright/test';
import { RawPlayer, nextAction } from './client.ts';
import { tapCard } from './hand.ts';

const { defaultBrowserType: _, ...phone } = devices['iPhone SE (3rd gen)'];

// Tanpa ini, game dari tes sebelumnya tetap jalan di belakang.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

/** Tiap pemain punya browser context sendiri, seperti HP yang berbeda. */
async function openPhone(browser: Browser, path: string, graphics?: '2d'): Promise<Page> {
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  if (graphics) await page.addInitScript((value) => localStorage.setItem('uh-no:graphics', value), graphics);
  await page.goto(path);
  return page;
}

/** `graphics`: '2d' untuk tes yang tidak soal tampilan meja. Tanpa kartu grafis, beberapa meja 3D sekaligus sangat berat untuk CI. */
async function startGame(browser: Browser, names: string[], graphics?: '2d'): Promise<Page[]> {
  const host = await openPhone(browser, '/', graphics);
  await host.getByText('Bikin room').click();
  await host.getByLabel('Namamu').fill(names[0]!);
  await host.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(host).toHaveURL(/\/[A-Z]{4}$/);
  const code = new URL(host.url()).pathname.slice(1);

  // Yang kedua mengetik kode, sisanya lewat link.
  const guests = await Promise.all(names.slice(1).map(async (name, i) => {
    const page = await openPhone(browser, i === 0 ? '/' : `/${code}`, graphics);
    if (i === 0) {
      await page.getByText('Gabung').click();
      await page.getByLabel('Kode room').fill(code.toLowerCase());
    }
    await page.getByLabel('Namamu').fill(name);
    await page.getByRole('button', { name: 'Gabung' }).click();
    return page;
  }));
  await host.getByRole('button', { name: `Mulai dengan ${names.length} orang` }).click();
  const pages = [host, ...guests];
  await Promise.all(pages.map((page) => expect(page.getByRole('region', { name: 'Kartumu' })).toBeVisible()));
  return pages;
}

/** Satu langkah lewat tombol yang benar-benar terlihat pemain. */
async function takeTurn(page: Page): Promise<void> {
  const playable = page.locator('.hand-card:enabled');
  if ((await playable.count()) > 0) {
    await tapCard(playable.first());
    const picker = page.getByRole('dialog');
    if (await picker.isVisible()) await picker.getByRole('button', { name: 'Hijau' }).click();
    return;
  }
  await page.getByRole('button', { name: 'Ambil kartu' }).click();
}

test('4 orang dari HP masing-masing main sampai ada yang menang, lalu lanjut ronde 2', async ({ browser }) => {
  test.setTimeout(240_000);
  const pages = await startGame(browser, ['Ani', 'Budi', 'Cici', 'Dodi'], '2d');
  const over = (page: Page) => page.getByRole('heading', { name: /(menang|juara)!$/ });

  for (let step = 0; !(await over(pages[0]!).isVisible()); step++) {
    expect(step).toBeLessThan(600);
    for (const page of pages) {
      const event = page.locator('.event');
      if (!(await page.getByRole('heading', { name: 'Giliranmu!' }).isVisible())) continue;
      const before = await event.textContent();
      await takeTurn(page);
      await expect(event).not.toHaveText(before!);
      const keep = page.getByRole('button', { name: 'Simpan kartu' });
      if (await keep.isVisible()) {
        await keep.click();
        await expect(event).toContainText('menyimpan');
      }
      const ready = page.getByRole('button', { name: 'Uh No!' });
      if (await ready.isVisible()) await ready.click();
      break;
    }
  }

  await Promise.all(pages.map((page) => expect(over(page)).toBeVisible()));
  await pages[0]!.getByRole('button', { name: /Ronde berikutnya|Main dari awal/ }).click();
  await Promise.all(pages.map((page) => expect(page.locator('.hand-card')).toHaveCount(7)));
});

test('turnamen dari HP: main di meja sendiri, tunggu meja lain, final, juara', async ({ browser }) => {
  test.setTimeout(180_000);
  const host = await openPhone(browser, '/create');
  await host.getByLabel('Namamu').fill('Ani');
  await host.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(host.getByText('kamu, host')).toBeVisible();
  const code = new URL(host.url()).pathname.slice(1);
  const bots: RawPlayer[] = [];
  for (let i = 2; i <= 19; i++) bots.push(await RawPlayer.join(code, `Pemain ${i}`));
  await expect(host.getByText('4 meja main bersamaan')).toBeVisible();
  const start = host.getByRole('button', { name: 'Mulai turnamen dengan 19 orang' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(host.getByText('2 teratas lolos')).toBeVisible();
  await expect(host.locator('.board3d .opponent:not(.beyond)').first()).toBeVisible();
  await expectNoOverlap(host, ['.round > *', '.board3d .opponent:not(.beyond)', '.spot > span:last-child', '.tools', '.pulse', '.turn-card', '.mine']);
  await expect(host.locator('.mine')).toBeInViewport({ ratio: 1 });

  const late = await openPhone(browser, `/${code}`);
  await late.getByLabel('Namamu').fill('Telat');
  await late.getByRole('button', { name: 'Gabung' }).click();
  await expect(late.getByRole('heading', { name: 'Turnamen sedang jalan' })).toBeVisible();
  await expect(late.locator('.standings')).toHaveCount(4);

  for (const bot of bots) bot.autoplay(100);
  const heat = host.getByRole('heading', { name: /Kamu lolos ke final!|Kamu gugur di peringkat/ });
  const playUntil = async (done: () => Promise<boolean>) => {
    while (!(await done())) {
      if (await host.getByRole('heading', { name: 'Giliranmu!' }).isVisible()) {
        const keep = host.getByRole('button', { name: 'Simpan kartu' });
        // Meja bisa selesai tepat di antara dua klik.
        await ((await keep.isVisible()) ? keep.click({ timeout: 1000 }) : takeTurn(host)).catch(() => {});
      }
      await host.waitForTimeout(50);
    }
  };
  await playUntil(() => heat.isVisible());
  await expect(host.locator('.standings')).toHaveCount(4);
  await expect(host.getByText('Final mulai dalam')).toBeVisible({ timeout: 60_000 });
  await expect(host.locator('.advancing')).toHaveCount(8);

  const champion = host.getByRole('heading', { name: /juara turnamen!$/ });
  const inFinal = await host.getByRole('heading', { name: 'Kamu lolos ke final!' }).isVisible();
  await expect(host.getByText('satu ronde, satu juara')).toBeVisible({ timeout: 20_000 });
  await expect(host.locator('.opponent')).toHaveCount(inFinal ? 7 : 8);
  if (!inFinal) await expect(host.getByText('Kamu menonton final.')).toBeVisible();
  await expect(late.getByText('Kamu menonton final.')).toBeVisible();
  await playUntil(() => champion.isVisible());
  await expect(late.getByRole('heading', { name: /juara turnamen!$/ })).toBeVisible();
  await expect(host.locator('.result li')).toHaveCount(8);
  await expect(host.getByRole('button', { name: 'Mulai turnamen dengan 20 orang' })).toBeVisible();
});

test('refresh di tengah game: kartu di tangan tetap sama', async ({ browser }) => {
  const [, second] = await startGame(browser, ['Ani', 'Budi']);
  const cards = () => second!.locator('.hand-card').evaluateAll((all) => all.map((card) => card.getAttribute('aria-label')));
  const before = await cards();
  expect(before).toHaveLength(7);
  await second!.reload();
  await expect(second!.locator('.hand-card')).toHaveCount(7);
  expect(await cards()).toEqual(before);
});

test('sinyal hilang tanpa pamit: tersambung lagi dengan kartu yang sama', async ({ browser }) => {
  const page = await openPhone(browser, '/create');
  let connections = 0;
  let signalLost = false;
  await page.routeWebSocket(/\/ws$/, (socket) => {
    const mine = ++connections;
    const server = socket.connectToServer();
    // Koneksi pertama jadi "zombie": masih terlihat terbuka, tapi pesannya tidak pernah sampai.
    const alive = () => mine > 1 || !signalLost;
    socket.onMessage((message) => alive() && server.send(message));
    server.onMessage((message) => alive() && socket.send(message));
  });
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(page.getByText('kamu, host')).toBeVisible();
  const friend = await RawPlayer.join(new URL(page.url()).pathname.slice(1), 'Budi');
  await page.getByRole('button', { name: 'Mulai dengan 2 orang' }).click();
  await expect(page.locator('.hand-card')).toHaveCount(7);
  await expect(page.getByRole('timer')).toBeVisible();
  const cards = () => page.locator('.hand-card').evaluateAll((all) => all.map((card) => card.getAttribute('aria-label')));
  const before = await cards();

  signalLost = true;
  // Pengecekan yang berulang tidak boleh menunda kesimpulan bahwa koneksinya mati.
  await page.evaluate(() => void setInterval(() => dispatchEvent(new Event('online')), 1000));
  await expect.poll(() => connections, { timeout: 8000 }).toBe(2);
  expect(await cards()).toEqual(before);

  await page.getByRole('button', { name: 'Ambil kartu' }).click();
  await friend.until(() => friend.view.event?.kind === 'draw');
});

async function chooseGraphics(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('group', { name: 'Grafik meja' }).getByRole('radio', { name }).click();
  await page.getByRole('button', { name: 'Tutup' }).click();
}

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

/** Satu HP asli, sisanya pemain tanpa browser. */
async function tableOf(browser: Browser, count: number): Promise<{ page: Page; others: RawPlayer[] }> {
  const page = await openPhone(browser, '/create');
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(page.getByText('kamu, host')).toBeVisible();
  const code = new URL(page.url()).pathname.slice(1);
  const others: RawPlayer[] = [];
  for (let i = 2; i <= count; i++) others.push(await RawPlayer.join(code, `Nama panjang ${i}`));
  const start = page.getByRole('button', { name: `Mulai dengan ${count} orang` });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(page.locator('.board3d .opponent')).toHaveCount(count - 1);
  return { page, others };
}

async function expectNoOverlap(page: Page, selectors: string[]): Promise<void> {
  const boxes = (await Promise.all(selectors.map((selector) => page.locator(selector).evaluateAll((all) =>
    all.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { name: element.textContent, x, y, width, height };
    }),
  )))).flat();
  // Yang tidak selalu ada: panah giliran, petunjuk menggeser, dan lawan kalau semuanya di luar pandangan.
  expect(boxes.length).toBeGreaterThanOrEqual(selectors.length - 2);
  for (const [i, a] of boxes.entries()) {
    expect(a.x, a.name!).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width, a.name!).toBeLessThanOrEqual(page.viewportSize()!.width);
    for (const b of boxes.slice(i + 1)) expect(overlaps(a, b), `${a.name} menimpa ${b.name}`).toBe(false);
  }
}

for (const count of [2, 3, 5, 8, 10]) {
  test(`meja 3D ${count} orang di HP kecil: tidak ada label yang tertimpa atau terpotong`, async ({ browser }) => {
    const { page } = await tableOf(browser, count);
    await expectNoOverlap(page, ['.board3d .opponent:not(.beyond)', '.look-to', '.look-hint', '.spot > span:last-child', '.tools', '.pulse', '.turn-card', '.mine']);
    await expect(page.locator('.hand-card').last()).toBeInViewport({ ratio: 1 });
    const narrowest = await page.locator('.board3d .opponent-name').evaluateAll((all) => Math.min(...all.map((name) => name.clientWidth)));
    expect(narrowest).toBeGreaterThanOrEqual(28);
  });
}

test('geser layar untuk menoleh ke tetangga', async ({ browser }) => {
  const { page } = await tableOf(browser, 10);
  const neighbour = page.locator('.board3d .opponent').last();
  const drag = async (by: number) => {
    await page.mouse.move(187 - by / 2, 200);
    await page.mouse.down();
    await page.mouse.move(187 + by / 2, 200, { steps: 8 });
    await page.mouse.up();
  };
  await expect(neighbour).toHaveClass(/beyond right/);
  await expect(page.getByText('Geser untuk melihat sekeliling')).toBeVisible();
  await drag(300);
  await drag(300);
  await expect(neighbour).not.toHaveClass(/beyond/);
  await expect(page.getByText('Geser untuk melihat sekeliling')).toHaveCount(0);
  await expect(page.locator('.board3d .opponent').first()).toHaveClass(/beyond left/);
  await expectNoOverlap(page, ['.board3d .opponent:not(.beyond)', '.look-to', '.tools', '.pulse', '.turn-card', '.mine']);

  // Panah di keyboard sama dengan menggeser.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  await expect(neighbour).toHaveClass(/beyond right/);
});

test('giliran orang yang tidak terlihat dikabarkan, dan panahnya menoleh ke dia', async ({ browser }) => {
  const { page, others } = await tableOf(browser, 10);
  // Nama yang tidak terlihat tidak ditampilkan, tapi giliran dan kartunya tetap dikabarkan.
  await expect(page.locator('.board3d .beyond .opponent-name')).toHaveCount(0);
  const arrow = page.getByRole('button', { name: /^Lihat Nama panjang/ });
  for (let i = 0; i < 12 && !(await arrow.isVisible()); i++) {
    const turnId = others[0]!.view.game!.turnId;
    const player = others.find(({ view }) => view.youId === turnId);
    const { seq } = others[0]!.view.event!;
    if (player) player.act(nextAction(player.view));
    else {
      const keep = page.getByRole('button', { name: 'Simpan kartu' });
      await (await keep.isVisible() ? keep : page.getByRole('button', { name: 'Ambil kartu' })).click();
    }
    await others[0]!.until(() => others[0]!.view.event!.seq !== seq);
    const { view } = others[0]!;
    const name = view.players.find(({ id }) => id === view.game!.turnId)!.name;
    await expect(page.locator('.turn-card h2')).toHaveText(name === 'Ani' ? 'Giliranmu!' : `Giliran ${name}`);
    await page.waitForTimeout(700);
  }
  await arrow.click();
  await expect(page.locator('.board3d .opponent.turn')).toBeVisible();
  await expect(arrow).toHaveCount(0);
});

test('mode 2D dengan 10 orang juga muat, dan pilihannya diingat', async ({ browser }) => {
  const { page } = await tableOf(browser, 10);
  await chooseGraphics(page, '2D');
  await expect(page.locator('.board3d')).toHaveCount(0);
  await expectNoOverlap(page, ['.opponent', '.pile', '.tools', '.turn-card', '.mine']);
  await expect(page.locator('.hand-card').last()).toBeInViewport({ ratio: 1 });

  await page.reload();
  await expect(page.locator('.center')).toBeVisible();
  await expect(page.locator('.board3d')).toHaveCount(0);
});

for (const [speed, wait] of Object.entries({ lambat: 60, 'sangat lambat': 500 })) {
  test(`perangkat ${speed} dipindah ke 2D sendiri, kecuali sengaja memilih 3D`, async ({ browser }) => {
    const page = await openPhone(browser, '/create');
    // Pura-pura tiap gambar butuh `wait` ms lebih lama.
    await page.addInitScript((ms) => {
      const next = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => window.setTimeout(() => next(callback), ms);
      // Tanpa ini, putaran gambar yang sudah dihentikan ikut jalan terus, dan animasinya malah jadi mulus.
      window.cancelAnimationFrame = (id) => window.clearTimeout(id);
    }, wait);
    await page.reload();
    await page.getByLabel('Namamu').fill('Ani');
    await page.getByRole('button', { name: 'Bikin room baru' }).click();
    await expect(page.getByText('kamu, host')).toBeVisible();
    const friend = await RawPlayer.join(new URL(page.url()).pathname.slice(1), 'Budi');
    await page.getByRole('button', { name: 'Mulai dengan 2 orang' }).click();

    await friend.until(() => friend.view.game !== null);

    const playUntil = async (done: () => Promise<boolean>) => {
      for (let i = 0; i < 80 && !(await done()); i++) {
        const isMine = friend.view.game!.turnId !== friend.view.youId;
        if (!isMine) friend.act({ type: friend.view.game!.options.pass ? 'pass' : 'draw' });
        else {
          const keep = page.getByRole('button', { name: 'Simpan kartu' });
          await ((await keep.isVisible()) ? keep : page.getByRole('button', { name: 'Ambil kartu' })).click().catch(() => {});
        }
        await page.waitForTimeout(250);
      }
    };
    const moved = page.getByText('dipindah ke 2D');
    await playUntil(() => moved.isVisible());
    await expect(moved).toBeVisible();
    await expect(page.locator('.board3d')).toHaveCount(0);

    await chooseGraphics(page, 'Tinggi');
    await expect(page.locator('.board3d canvas')).toBeVisible();
    let steps = 0;
    await playUntil(async () => ++steps > 25);
    await expect(page.locator('.board3d canvas')).toBeVisible();
  });
}

test('sinyal dan FPS tampil di pojok, bisa dimatikan, dan menoleh digambar di setiap frame', async ({ browser }) => {
  const { page } = await tableOf(browser, 10);
  const pulse = page.locator('.pulse');
  await expect(pulse).toContainText(/\d+ ms/);
  await page.waitForTimeout(1500);

  // Menggambar hanya di setiap frame kedua membuat menoleh terasa patah-patah di perangkat secepat apa pun.
  const { frames, drawn } = await page.evaluate(async () => {
    const { prototype } = WebGL2RenderingContext;
    const { drawElements } = prototype;
    let isDrawn = false;
    prototype.drawElements = function (...args) {
      isDrawn = true;
      return drawElements.apply(this, args);
    };
    let drawn = 0;
    const frames = 60;
    for (let i = 0; i < frames; i++) {
      if (i % 5 === 0) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: i % 20 < 10 ? 'ArrowRight' : 'ArrowLeft', bubbles: true }));
      await new Promise(requestAnimationFrame);
      if (isDrawn) drawn++;
      isDrawn = false;
    }
    return { frames, drawn };
  });
  expect(drawn / frames).toBeGreaterThan(0.8);
  await expect(pulse).toContainText(/\d+ FPS/);
  await expectNoOverlap(page, ['.board3d .opponent:not(.beyond)', '.tools', '.pulse', '.turn-card', '.mine']);

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Sinyal & FPS' }).uncheck();
  await expect(pulse).toHaveCount(0);
});

test('tanpa WebGL langsung memakai 2D', async ({ browser }) => {
  const page = await openPhone(browser, '/create');
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(page.getByText('kamu, host')).toBeVisible();
  await RawPlayer.join(new URL(page.url()).pathname.slice(1), 'Budi');
  await page.getByRole('button', { name: 'Mulai dengan 2 orang' }).click();
  await expect(page.locator('.center')).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('group', { name: 'Grafik meja' })).toHaveCount(0);
});

test('penonton mengganggu meja, dan pemain tetap bisa main di baliknya', async ({ browser }) => {
  const [host, guest] = (await startGame(browser, ['Ani', 'Budi'], '2d')) as [Page, Page];
  const watcher = await openPhone(browser, new URL(host.url()).pathname, '2d');
  await watcher.getByLabel('Namamu').fill('Cici');
  await watcher.getByRole('button', { name: 'Gabung' }).click();
  const smoke = watcher.getByRole('button', { name: 'Kasih asap' });
  await expect(smoke).toBeInViewport({ ratio: 1 });
  await smoke.click();
  // Asapnya cuma tampil sebentar, jadi ketiganya dilihat bersamaan.
  await Promise.all([
    expect(host.getByText('Cici bikin asap!')).toBeVisible(),
    expect(guest.getByText('Cici bikin asap!')).toBeVisible(),
    expect(watcher.getByText('Kamu bikin asap!')).toBeVisible(),
  ]);
  await expect(smoke).toBeDisabled();

  await host.getByRole('button', { name: 'Ambil kartu' }).click({ timeout: 1500 });
  await expect(host.locator('.event')).toContainText('ambil 1 kartu');
  await expect(host.locator('.heckle')).toHaveCount(0);
  await expect(host.getByRole('group', { name: 'Ganggu meja' })).toHaveCount(0);
});

test('suara berbunyi setelah layar disentuh, dan pilihan senyap diingat', async ({ browser }) => {
  const page = await openPhone(browser, '/create');
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createGain;
    const counter = window as unknown as { sounds: number };
    counter.sounds = 0;
    AudioContext.prototype.createGain = function () {
      counter.sounds++;
      return original.call(this);
    };
  });
  await page.reload();
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Bikin room baru' }).click();
  await expect(page.getByText('kamu, host')).toBeVisible();
  const friend = await RawPlayer.join(new URL(page.url()).pathname.slice(1), 'Budi');
  await page.getByRole('button', { name: 'Mulai dengan 2 orang' }).click();
  const sounds = () => page.evaluate(() => (window as unknown as { sounds: number }).sounds);
  await expect.poll(sounds).toBeGreaterThan(0);

  const menu = page.getByRole('button', { name: 'Menu' });
  const button = page.getByRole('switch', { name: 'Suara' });
  await menu.click();
  await expect(button).toBeChecked();
  await button.click();
  await expect(button).not.toBeChecked();
  await page.getByRole('button', { name: 'Tutup' }).click();
  const before = await sounds();
  await page.getByRole('button', { name: 'Ambil kartu' }).click();
  await friend.until(() => friend.view.event?.kind === 'draw');
  await expect(page.locator('.event')).toContainText('ambil 1 kartu');
  expect(await sounds()).toBe(before);

  await page.reload();
  await menu.click();
  await expect(button).not.toBeChecked();
  await button.click();
  await expect(button).toBeChecked();
});

test('kode room yang salah memberi tahu pemain', async ({ browser }) => {
  const page = await openPhone(browser, '/ZZZZ');
  await page.getByLabel('Namamu').fill('Ani');
  await page.getByRole('button', { name: 'Gabung' }).click();
  await expect(page.getByRole('heading', { name: 'Room nggak ketemu' })).toBeVisible();
});

test('reaksi muncul di layar teman, di sebelah pengirimnya', async ({ browser }) => {
  const [host, guest] = (await startGame(browser, ['Ani', 'Budi'])) as [Page, Page];
  await guest.getByRole('button', { name: 'Kirim reaksi' }).click();
  await guest.getByRole('button', { name: 'Tepuk tangan' }).click();
  await expect(host.locator('.opponent').getByRole('img', { name: 'Tepuk tangan' })).toBeVisible();
  await expect(guest.locator('.mine').getByRole('img', { name: 'Tepuk tangan' })).toBeVisible();
  await expect(host.locator('.emote')).toHaveCount(0, { timeout: 4000 });
});

test('dua orang dan bot: bot jalan sendiri, dan main otomatis bisa dinyalakan lalu dimatikan', async ({ browser }) => {
  const host = await openPhone(browser, '/create');
  await host.getByLabel('Namamu').fill('Ani');
  await host.getByRole('button', { name: 'Bikin room baru' }).click();
  for (const count of ['1', '2']) {
    await host.getByRole('button', { name: 'Tambah bot' }).click();
    await expect(host.getByRole('status', { name: 'Jumlah bot' })).toHaveText(count);
  }
  const friend = await RawPlayer.join(new URL(host.url()).pathname.slice(1), 'Budi');
  friend.autoplay();
  await host.getByRole('button', { name: 'Mulai dengan 2 orang dan 2 bot' }).click();
  await expect(host.locator('.opponent')).toHaveCount(3);

  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('switch', { name: 'Main otomatis' }).click();
  await host.getByRole('button', { name: 'Tutup' }).click();
  // Tanpa disentuh lagi, semua orang tetap jalan bergantian.
  const movers = () => new Set(friend.received.flatMap((message) => (message.type === 'state' && message.view.event?.kind !== 'start' ? [message.view.event?.playerId] : [])));
  await expect.poll(() => movers().size, { timeout: 30_000 }).toBe(4);
  expect(friend.view.event?.kind).not.toBe('timeout');
  await host.getByRole('button', { name: 'Aku balik' }).click();
  await expect(host.getByText('Kamu lagi main otomatis')).toHaveCount(0);
  await friend.until(() => friend.view.players.every((player) => !player.auto));
});
