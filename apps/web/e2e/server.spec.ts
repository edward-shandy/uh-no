import { expect, test } from '@playwright/test';
import { CLOSE, HECKLE_GAP_MS, MAX_CALL, TURN_MS } from '../src/shared/protocol.ts';
import { RawPlayer, createRoom, nextAction } from './client.ts';

async function startedRoom(count: number) {
  const code = await createRoom();
  const players: RawPlayer[] = [];
  for (let i = 0; i < count; i++) players.push(await RawPlayer.join(code, `Pemain ${i + 1}`));
  players[0]!.send({ type: 'start' });
  await Promise.all(players.map((player) => player.until(() => player.view.game !== null)));
  return { code, players };
}

/** Periksa semua pesan yang pernah diterima: hanya kartu sendiri dan kartu yang terbuka di meja. */
function expectNoLeaks(players: RawPlayer[]): void {
  for (const player of players) {
    expect(player.errors).toEqual([]);
    const otherTokens = players.filter((other) => other !== player).map((other) => other.identity!.token);
    for (const [i, raw] of player.rawReceived.entries()) {
      for (const token of otherTokens) if (raw.includes(token)) throw new Error('Token pemain lain bocor');
      const message = player.received[i]!;
      if (message.type !== 'state') continue;
      const { game, event, youId } = message.view;
      const hand = game?.hand ?? [];
      // Kartu yang boleh ada: tanganku, kartu teratas, dan kartu yang barusan dibuang.
      const allowed = game ? hand.length + 1 + (event?.card ? 1 : 0) : 0;
      expect(raw.match(/"kind":"(number|skip|reverse|draw2|wild|wild4)"/g) ?? []).toHaveLength(allowed);
      expect(hand).toHaveLength(game?.seats.find(({ id }) => id === youId)?.cardCount ?? 0);
    }
  }
}

for (const count of [2, 10]) {
  test(`${count} pemain tamat satu ronde tanpa ada kartu yang bocor`, async () => {
    const { players } = await startedRoom(count);
    for (let turn = 0; players[0]!.view.game!.result === null; turn++) {
      expect(turn).toBeLessThan(3000);
      const current = players.find((player) => player.view.youId === player.view.game!.turnId)!;
      const seen = players.map((player) => player.received.length);
      current.act(nextAction(current.view));
      await Promise.all(players.map((player, i) => player.until(() => player.received.length > seen[i]!)));
    }

    const { result } = players[0]!.view.game!;
    const winner = players[0]!.view.players.find((player) => player.id === result!.winnerId)!;
    expect(winner.score).toBe(result!.points);

    expectNoLeaks(players);
  });
}

test('turnamen 20 pemain: 4 meja bersamaan, final, lalu satu juara', async () => {
  const { code, players } = await startedRoom(20);
  const host = players[0]!;
  for (const table of [0, 1, 2, 3]) {
    expect(players.filter((player) => player.view.tournament!.yourTable === table)).toHaveLength(5);
  }

  for (const player of players) player.autoplay();
  await Promise.all(players.map((player) => player.until(() => player.view.tournament!.finalMsLeft !== null, 60_000)));
  const { tables: heats } = host.view.tournament!;
  expect(heats.every((table) => table.done && table.standings[0]!.cardCount === 0)).toBe(true);
  const advancing = heats.flatMap((table) => table.standings.slice(0, 2).map(({ id }) => id));

  // Seorang finalis putus di jeda, lalu kembali ke kursinya di final.
  const finalist = players.find((player) => player !== host && advancing.includes(player.view.youId))!;
  finalist.close();
  await host.until(() => host.view.tournament!.stage === 'final', 20_000);
  expect(host.view.game!.seats.map(({ id }) => id).toSorted()).toEqual(advancing.toSorted());
  const back = await RawPlayer.join(code, 'Siapa saja', finalist.identity!.token);
  expect(back.view.game!.hand.length).toBeGreaterThanOrEqual(7);
  back.autoplay();

  const everyone = players.with(players.indexOf(finalist), back);
  await Promise.all(everyone.map((player) => player.until(() => player.view.game!.result !== null, 60_000)));
  expect(new Set(everyone.map((player) => player.view.game!.result!.winnerId)).size).toBe(1);
  expect(advancing).toContain(host.view.game!.result!.winnerId);
  expectNoLeaks(everyone);
});

test('aksi curang ditolak dan tidak mengubah meja', async () => {
  const { code, players } = await startedRoom(3);
  const [host, second, third] = players as [RawPlayer, RawPlayer, RawPlayer];
  const before = JSON.stringify(host.view);
  const cardOf = (player: RawPlayer) => player.view.game!.hand[0]!.id;

  expect(await second.rejected(() => second.act({ type: 'draw' }))).toBe('not-your-turn');
  // Mengaku sebagai host: playerId dari client diabaikan.
  expect(await second.rejected(() =>
    second.sendRaw(JSON.stringify({ type: 'action', playerId: host.view.youId, action: { type: 'draw', playerId: host.view.youId } })),
  )).toBe('not-your-turn');
  expect(await host.rejected(() => host.act({ type: 'play', cardId: cardOf(third), color: 'red' }))).toBe('card-not-in-hand');
  expect(await host.rejected(() => host.act({ type: 'catch', targetId: second.view.youId }))).toBe('cannot-catch');
  expect(await host.rejected(() => host.send({ type: 'start' }))).toBe('round-in-progress');
  expect(await second.rejected(() => second.send({ type: 'start' }))).toBe('not-host');
  for (const junk of ['', '{', 'null', '[]', '{"type":"action","action":{"type":"timeout"}}', 'x'.repeat(5000)]) {
    expect(await second.rejected(() => second.sendRaw(junk))).toBe('bad-message');
  }

  const stranger = new RawPlayer(code);
  await stranger.opened();
  expect(await stranger.rejected(() => stranger.act({ type: 'draw' }))).toBe('not-joined');
  expect(stranger.maybeView).toBeUndefined();

  expect(JSON.stringify(host.view)).toBe(before);
});

test('gangguan penonton sampai ke semua orang, tanpa mengubah meja', async () => {
  const { code, players } = await startedRoom(2);
  const watchers = [await RawPlayer.join(code, 'Penonton 1'), await RawPlayer.join(code, 'Penonton 2')] as const;
  const everyone = [...players, ...watchers];
  await players[0]!.until(() => players[0]!.view.players.length === 4);
  const before = JSON.stringify(players[0]!.view);

  watchers[0].send({ type: 'heckle', kind: 'tomato' });
  await Promise.all(everyone.map((player) => player.until(() => player.heckles.length === 1)));
  expect(players[1]!.heckles[0]).toEqual({ type: 'heckle', kind: 'tomato', playerId: watchers[0].view.youId });

  expect(await watchers[0].rejected(() => watchers[0].send({ type: 'heckle', kind: 'horn' }))).toBe('too-soon');
  expect(await watchers[1].rejected(() => watchers[1].send({ type: 'heckle', kind: 'horn' }))).toBe('too-soon');
  expect(await players[0]!.rejected(() => players[0]!.send({ type: 'heckle', kind: 'horn' }))).toBe('cannot-heckle');
  await new Promise((resolve) => setTimeout(resolve, HECKLE_GAP_MS));
  watchers[1].send({ type: 'heckle', kind: 'smoke' });
  await players[0]!.until(() => players[0]!.heckles.length === 2);
  expect(JSON.stringify(players[0]!.view)).toBe(before);
});

test('dua aksi hampir bersamaan: hanya yang pertama berlaku', async () => {
  const { players } = await startedRoom(3);
  const host = players[0]!;
  const handBefore = host.view.game!.hand.length;
  const error = await host.rejected(() => {
    host.act({ type: 'draw' });
    host.act({ type: 'draw' });
  });
  expect(['already-drew', 'not-your-turn']).toContain(error);
  expect(host.view.game!.hand).toHaveLength(handBefore + 1);
});

test('putus lalu kembali dengan token: kartunya sama, dan kursi lama ditutup', async () => {
  const { code, players } = await startedRoom(3);
  const [host, second] = players as [RawPlayer, RawPlayer];
  const { hand } = second.view.game!;
  const { token, playerId } = second.identity!;

  second.close();
  await host.until(() => !host.view.players[1]!.connected);
  const back = await RawPlayer.join(code, 'Siapa saja', token);
  expect(back.identity!.playerId).toBe(playerId);
  expect(back.view.game!.hand).toEqual(hand);
  await host.until(() => host.view.players[1]!.connected);

  const elsewhere = await RawPlayer.join(code, 'Siapa saja', token);
  await back.until(() => back.closeCode !== null);
  expect(back.closeCode).toBe(CLOSE.replaced);
  expect(elsewhere.view.players).toHaveLength(3);
});

test('putus saat giliran sendiri: meja tetap jalan, kartunya menunggu', async () => {
  const { code, players } = await startedRoom(3);
  const [first, second] = players as [RawPlayer, RawPlayer];
  const { hand } = first.view.game!;
  const { token } = first.identity!;

  first.close();
  await second.until(() => second.view.game!.turnId === second.view.youId, TURN_MS + 5000);
  expect(second.view.event).toMatchObject({ kind: 'timeout', playerId: first.view.youId });
  expect(second.view.game!.turnMsLeft).toBeGreaterThan(TURN_MS - 1000);

  const back = await RawPlayer.join(code, 'Siapa saja', token);
  expect(back.view.game!.hand.slice(0, hand.length)).toEqual(hand);
  expect(back.view.game!.hand).toHaveLength(hand.length + 1);
});

test('semua orang pergi: game dijeda dan lanjut dari titik yang sama', async () => {
  const { code, players } = await startedRoom(2);
  const [first, second] = players as [RawPlayer, RawPlayer];
  const before = first.view.game!;
  first.close();
  second.close();
  await new Promise((resolve) => setTimeout(resolve, TURN_MS + 3000));

  const back = await RawPlayer.join(code, 'Siapa saja', first.identity!.token);
  expect(back.view.game!.hand).toEqual(before.hand);
  expect(back.view.game!.turnId).toBe(before.turnId);
  expect(back.view.game!.turnMsLeft).toBeGreaterThan(TURN_MS - 1000);
});

test('rebutan: hanya yang punya kartu persis sama yang bisa menyela', async () => {
  const { players } = await startedRoom(10);
  const host = players[0]!;
  const step = async (player: RawPlayer, action: Parameters<RawPlayer['act']>[0]) => {
    const seen = players.map((other) => other.received.length);
    player.act(action);
    await Promise.all(players.map((other, i) => other.until(() => other.received.length > seen[i]!)));
  };
  const outOfTurn = () => players.filter((player) => player.view.game!.turnId !== player.view.youId);
  const jumper = () => outOfTurn().find((player) => player.view.game!.options.play.length > 0);

  for (let turn = 0; !jumper(); turn++) {
    expect(turn).toBeLessThan(3000);
    if (host.view.game!.result) {
      const seen = players.map((player) => player.received.length);
      host.send({ type: 'start' });
      await Promise.all(players.map((player, i) => player.until(() => player.received.length > seen[i]!)));
      continue;
    }
    const current = players.find((player) => player.view.youId === player.view.game!.turnId)!;
    await step(current, nextAction(current.view));
  }

  const bystander = outOfTurn().find((player) => player.view.game!.options.play.length === 0)!;
  const wrongCard = bystander.view.game!.hand[0]!.id;
  expect(await bystander.rejected(() => bystander.act({ type: 'play', cardId: wrongCard }))).toBe('not-your-turn');

  const winner = jumper()!;
  const { topCard, hand, options } = winner.view.game!;
  await step(winner, { type: 'play', cardId: options.play[0]! });
  expect(host.view.event).toMatchObject({ kind: 'play', playerId: winner.view.youId, jumpIn: true });
  expect({ ...host.view.game!.topCard, id: 0 }).toEqual({ ...topCard, id: 0 });
  expect(winner.view.game!.hand).toHaveLength(hand.length - 1);
});

test('room yang tidak ada dan room penuh ditolak', async () => {
  const lost = new RawPlayer('ZZZZ');
  await lost.opened();
  lost.send({ type: 'join', name: 'Nyasar' });
  await lost.until(() => lost.closeCode !== null);
  expect(lost.closeCode).toBe(CLOSE.roomNotFound);

  const { code } = await startedRoom(20);
  const late = new RawPlayer(code);
  await late.opened();
  late.send({ type: 'join', name: 'Telat' });
  await late.until(() => late.closeCode !== null);
  expect(late.closeCode).toBe(CLOSE.roomFull);
});

test('obrolan suara: pesan sambungan hanya diteruskan antar yang ikut, dan dibatasi satu meja penuh', async () => {
  const { players } = await startedRoom(12);
  const [first, second, outsider] = players as [RawPlayer, RawPlayer, RawPlayer];
  const voiceOf = (player: RawPlayer) => player.view.players.find(({ id }) => id === player.view.youId)!.voice;
  const relayed = (player: RawPlayer) => player.received.filter((message) => message.type === 'rtc');

  for (const player of [first, second]) {
    player.send({ type: 'voice', on: true });
    await player.until(() => voiceOf(player) !== null);
    expect(player.received.find((message) => message.type === 'call')!.iceServers.length).toBeGreaterThan(0);
  }
  expect(voiceOf(second)).toBeGreaterThan(voiceOf(first)!);

  // Orang luar tidak bisa mengirim, dan yang ikut tidak bisa mengaku sebagai nomor lain.
  outsider.send({ type: 'rtc', to: voiceOf(second)!, data: { palsu: true } });
  first.sendRaw(JSON.stringify({ type: 'rtc', to: voiceOf(second), from: 99, data: { attempt: 1 } }));
  await second.until(() => relayed(second).length > 0);
  expect(relayed(second)).toEqual([{ type: 'rtc', from: voiceOf(first), data: { attempt: 1 } }]);
  for (const player of players.slice(2)) expect(relayed(player)).toEqual([]);

  for (const player of players.slice(2, MAX_CALL)) player.send({ type: 'voice', on: true });
  await Promise.all(players.slice(2, MAX_CALL).map((player) => player.until(() => voiceOf(player) !== null)));
  const late = players[MAX_CALL]!;
  expect(await late.rejected(() => late.send({ type: 'voice', on: true }))).toBe('call-full');

  // Satu orang terputus: nomornya hilang, dan tempatnya bisa dipakai.
  second.close();
  await first.until(() => !first.view.players.some((player) => player.id === second.identity!.playerId && player.voice !== null));
  late.send({ type: 'voice', on: true });
  await late.until(() => voiceOf(late) !== null);
});

test('bot online: hanya host yang mengatur, kartunya tidak bocor, dan rondenya tamat sendiri', async () => {
  const code = await createRoom();
  const players = [await RawPlayer.join(code, 'Ani'), await RawPlayer.join(code, 'Budi')] as const;
  const [host, guest] = players;
  expect(await guest.rejected(() => guest.send({ type: 'bots', count: 2, level: 'hard' }))).toBe('not-host');
  host.send({ type: 'bots', count: 2, level: 'hard' });
  await guest.until(() => guest.view.players.length === 4);
  host.send({ type: 'start' });
  for (const player of players) player.autoplay();
  await host.until(() => Boolean(host.view.game?.result), 80_000);
  expect(host.view.game!.seats).toHaveLength(4);
  for (const { rawReceived } of players) {
    for (const raw of rawReceived) for (const secret of ['"plans"', '"drawPile"', '"missed"']) expect(raw).not.toContain(secret);
  }
  expectNoLeaks([host]);
});
