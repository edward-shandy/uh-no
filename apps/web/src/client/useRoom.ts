import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLOSE, HECKLE_COOLDOWN_MS, HECKLE_GAP_MS, PING, PONG,
  type ClientMessage, type HeckleKind, type PlayerAction, type RoomError, type RoomView, type ServerMessage,
} from '../shared/protocol.ts';
import { loadSession, saveSession } from './session.ts';

const MAX_RETRY_DELAY = 8000;
const PING_EVERY = 15_000;
const PONG_WITHIN = 5000;

const HECKLE_MS = 2600;

export type EndReason = keyof typeof CLOSE;

/** Tampilan room, plus kapan diterima supaya sisa waktu giliran bisa dihitung di perangkat ini. */
export interface Snapshot {
  view: RoomView;
  receivedAt: number;
}

/** Gangguan yang sedang tampil, di titik acak di atas meja (0–1). */
export interface Heckle {
  id: number;
  kind: HeckleKind;
  playerId: string;
  x: number;
  y: number;
}

/** Sambungan ke satu room, termasuk menyambung ulang sendiri. */
export function useRoom(code: string, name: string) {
  const socketRef = useRef<WebSocket | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [online, setOnline] = useState(false);
  const [ended, setEnded] = useState<EndReason | null>(null);
  const [heckle, setHeckle] = useState<Heckle | null>(null);
  /** Kapan pemain ini boleh mengganggu lagi. */
  const [heckleReadyAt, setHeckleReadyAt] = useState(0);
  /** Objek baru tiap kali, supaya error yang sama dua kali tetap muncul lagi. */
  const [error, setError] = useState<{ code: RoomError } | null>(null);

  useEffect(() => {
    let attempt = 0;
    let heckleId = 0;
    let myId = '';
    let hideHeckle: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pongDeadline: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      abandon();
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${location.host}/api/rooms/${code}/ws`);
      socketRef.current = socket;

      socket.onopen = () => {
        const token = loadSession(code)?.token;
        socket.send(JSON.stringify({ type: 'join', name, ...(token && { token }) } satisfies ClientMessage));
      };
      socket.onmessage = (event) => {
        // Pesan apa pun membuktikan koneksinya masih hidup.
        clearTimeout(pongDeadline);
        if (event.data === PONG) return;
        const message = JSON.parse(event.data as string) as ServerMessage;
        if (message.type === 'joined') {
          attempt = 0;
          myId = message.playerId;
          saveSession(code, { name, token: message.token });
          setOnline(true);
        } else if (message.type === 'state') {
          setSnapshot({ view: message.view, receivedAt: Date.now() });
          setError(null);
        } else if (message.type === 'heckle') {
          const { kind, playerId } = message;
          setHeckle({ id: ++heckleId, kind, playerId, x: 0.32 + Math.random() * 0.36, y: 0.25 + Math.random() * 0.45 });
          clearTimeout(hideHeckle);
          hideHeckle = setTimeout(() => setHeckle(null), HECKLE_MS);
          const wait = playerId === myId ? HECKLE_COOLDOWN_MS : HECKLE_GAP_MS;
          setHeckleReadyAt((current) => Math.max(current, Date.now() + wait));
        } else {
          setError({ code: message.error });
        }
      };
      socket.onclose = (event) => {
        const reason = (Object.keys(CLOSE) as EndReason[]).find((key) => CLOSE[key] === event.code);
        if (reason) {
          stop();
          setEnded(reason);
        } else {
          setOnline(false);
          retry = setTimeout(connect, Math.min(500 * 2 ** attempt++, MAX_RETRY_DELAY));
        }
      };
    }

    /** Lepas socket lama tanpa menunggu onclose, yang bisa telat lama kalau jaringannya sudah mati. */
    function abandon() {
      clearTimeout(retry);
      clearTimeout(pongDeadline);
      const socket = socketRef.current;
      if (!socket) return;
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
      socketRef.current = null;
    }

    function checkAlive() {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.CONNECTING) return;
      if (socket?.readyState !== WebSocket.OPEN) return connect();
      socket.send(PING);
      clearTimeout(pongDeadline);
      pongDeadline = setTimeout(() => {
        setOnline(false);
        connect();
      }, PONG_WITHIN);
    }

    // HP baru dibuka lagi atau sinyal baru kembali: cek sekarang, jangan tunggu ping berikutnya.
    const onVisible = () => document.visibilityState === 'visible' && checkAlive();
    const ping = setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN) checkAlive();
    }, PING_EVERY);
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('online', checkAlive);

    function stop() {
      clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisible);
      removeEventListener('online', checkAlive);
      abandon();
    }

    connect();
    return stop;
  }, [code, name]);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);
  const start = useCallback(() => send({ type: 'start' }), [send]);
  const act = useCallback((action: PlayerAction) => send({ type: 'action', action }), [send]);

  const sendHeckle = useCallback((kind: HeckleKind) => send({ type: 'heckle', kind }), [send]);

  return { snapshot, online, ended, error, heckle, heckleReadyAt, start, act, sendHeckle };
}
