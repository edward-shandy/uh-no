import type { BotLevel, RandomState } from '@uh-no/rules';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ClientMessage, RoomError } from '../../shared/protocol.ts';
import {
  addPlayer, createRoom, nextDeadline, pause, playAction, resume, setAuto, setBots, startRound, tick, viewFor,
  type Room, type RoomResult,
} from '../../room/room.ts';
import { lastName } from '../session.ts';
import type { Snapshot } from '../useRoom.ts';

/** Main lawan bot, seluruhnya di perangkat ini. Aturan dan logika room-nya sama persis dengan yang di server. */

/** Ganti kalau bentuk Room berubah. */
const SAVE_KEY = 'uh-no:local-v1';
const YOU = 'you';
const PRESENT = new Set([YOU]);

function newSeed(): RandomState {
  const [a, b, c, d] = crypto.getRandomValues(new Uint32Array(4));
  return [a!, b!, c!, d!];
}

function load(): Room | null {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Room | null;
  } catch {
    return null;
  }
}

export function hasLocalGame(): boolean {
  return load() !== null;
}

function begin(bots: number, level: BotLevel): Room {
  const now = Date.now();
  const steps: ((room: Room) => RoomResult)[] = [
    (room) => addPlayer(room, { id: YOU, token: '', name: lastName() || 'Kamu' }, PRESENT),
    (room) => setBots(room, YOU, bots, level, PRESENT),
    (room) => startRound(room, YOU, PRESENT, newSeed, now),
  ];
  return steps.reduce((room, step) => {
    const result = step(room);
    if (!result.ok) throw new Error(result.error);
    return result.room;
  }, createRoom('', false));
}

export function useLocalRoom() {
  const [room, setRoom] = useState<Room | null>(() => {
    const saved = load();
    return saved && resume(saved, Date.now());
  });
  const [error, setError] = useState<{ code: RoomError } | null>(null);

  useEffect(() => {
    if (room) localStorage.setItem(SAVE_KEY, JSON.stringify(room));
    else localStorage.removeItem(SAVE_KEY);
    const deadline = room && nextDeadline(room);
    if (deadline === null) return;
    const timer = setTimeout(
      // Jam perangkat bisa sedang dikoreksi, sehingga timer berbunyi sebelum waktunya menurut Date.now(). Tanpa Math.max,
      // tidak ada yang berubah dan tidak ada yang menjadwalkan lagi.
      () => setRoom((current) => current && tick(current, Math.max(Date.now(), deadline), newSeed, PRESENT)),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [room]);

  // Selama layar tidak dilihat, bot ikut menunggu.
  useEffect(() => {
    const onVisibility = () => {
      const change = document.hidden ? pause : resume;
      setRoom((current) => current && change(current, Date.now()));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const snapshot = useMemo((): Snapshot | null => {
    const now = Date.now();
    return room && { view: viewFor(room, YOU, PRESENT, now), receivedAt: now };
  }, [room]);

  const send = useCallback((message: ClientMessage) => {
    if (!room) return;
    const now = Date.now();
    const result = handle(room, message, now);
    if (result.ok) setRoom(result.room);
    setError(result.ok ? null : { code: result.error });
  }, [room]);

  const start = useCallback((bots: number, level: BotLevel) => setRoom(begin(bots, level)), []);
  const restart = useCallback(() => setRoom(null), []);
  return { snapshot, error, send, start, restart };
}

function handle(room: Room, message: ClientMessage, now: number): RoomResult {
  switch (message.type) {
    case 'start':
      return startRound(room, YOU, PRESENT, newSeed, now);
    case 'action':
      return playAction(room, YOU, message.action, now);
    case 'bots':
      return setBots(room, YOU, message.count, message.level, PRESENT);
    case 'auto':
      return { ok: true, room: setAuto(room, YOU, message.on, now) };
    // Sisanya hanya berarti kalau ada orang lain.
    default:
      return { ok: true, room };
  }
}
