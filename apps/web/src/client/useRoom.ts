import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLOSE, HECKLE_COOLDOWN_MS, HECKLE_GAP_MS, PING, PONG,
  type ClientMessage, type HeckleKind, type RoomError, type RoomView, type ServerMessage,
} from '../shared/protocol.ts';
import type { Emotes } from './emote/emotes.tsx';
import { setPing } from './pulse/store.ts';
import { loadSession, saveSession } from './session.ts';
import { Voice } from './voice/voice.ts';

const MAX_RETRY_DELAY = 8000;
/** Cukup sering supaya koneksi mati ketahuan jauh sebelum giliran habis. */
const PING_EVERY = 5000;
const PONG_WITHIN = 4000;

const HECKLE_MS = 2600;
const EMOTE_MS = 2400;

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
  const [emotes, setEmotes] = useState<Emotes>({});
  const [voice, setVoice] = useState<Voice | null>(null);
  /** Objek baru tiap kali, supaya error yang sama dua kali tetap muncul lagi. */
  const [error, setError] = useState<{ code: RoomError } | null>(null);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  useEffect(() => {
    let attempt = 0;
    let pingedAt = 0;
    let lastId = 0;
    let myId = '';
    let hideHeckle: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pongDeadline: ReturnType<typeof setTimeout> | undefined;

    const call = new Voice(send);
    setVoice(call);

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
        stopWaiting();
        if (event.data === PONG) return setPing(Math.round(performance.now() - pingedAt));
        const message = JSON.parse(event.data as string) as ServerMessage;
        if (message.type === 'joined') {
          attempt = 0;
          myId = message.playerId;
          saveSession(code, { name, token: message.token });
          setOnline(true);
          checkAlive();
          call.roomJoined();
        } else if (message.type === 'state') {
          setSnapshot({ view: message.view, receivedAt: Date.now() });
          setError(null);
          call.update(message.view);
        } else if (message.type === 'heckle') {
          const { kind, playerId } = message;
          setHeckle({ id: ++lastId, kind, playerId, x: 0.32 + Math.random() * 0.36, y: 0.25 + Math.random() * 0.45 });
          clearTimeout(hideHeckle);
          hideHeckle = setTimeout(() => setHeckle(null), HECKLE_MS);
          const wait = playerId === myId ? HECKLE_COOLDOWN_MS : HECKLE_GAP_MS;
          setHeckleReadyAt((current) => Math.max(current, Date.now() + wait));
        } else if (message.type === 'emote') {
          const { kind, playerId } = message;
          const id = ++lastId;
          setEmotes((current) => ({ ...current, [playerId]: { id, kind } }));
          setTimeout(() => setEmotes((current) => {
            // Yang lebih baru dari pemain yang sama jangan ikut terhapus.
            if (current[playerId]?.id !== id) return current;
            const { [playerId]: _, ...rest } = current;
            return rest;
          }), EMOTE_MS);
        } else if (message.type === 'call') {
          call.accepted(message.iceServers);
        } else if (message.type === 'rtc') {
          call.signal(message.from, message.data);
        } else {
          setError({ code: message.error });
          if (message.error === 'call-full') call.rejected();
        }
      };
      socket.onclose = (event) => {
        const reason = (Object.keys(CLOSE) as EndReason[]).find((key) => CLOSE[key] === event.code);
        if (reason) {
          stop();
          setEnded(reason);
        } else {
          setOnline(false);
          setPing(null);
          retry = setTimeout(connect, Math.min(500 * 2 ** attempt++, MAX_RETRY_DELAY));
        }
      };
    }

    /** Lepas socket lama tanpa menunggu onclose, yang bisa telat lama kalau jaringannya sudah mati. */
    function abandon() {
      setPing(null);
      clearTimeout(retry);
      stopWaiting();
      const socket = socketRef.current;
      if (!socket) return;
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
      socketRef.current = null;
    }

    function stopWaiting() {
      clearTimeout(pongDeadline);
      pongDeadline = undefined;
    }

    function checkAlive() {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.CONNECTING) return;
      if (socket?.readyState !== WebSocket.OPEN) return connect();
      // Masih menunggu jawaban yang tadi; menghitung ulang dari awal hanya menunda ketahuannya.
      if (pongDeadline !== undefined) return;
      pingedAt = performance.now();
      socket.send(PING);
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
      call.dispose();
      abandon();
    }

    connect();
    return stop;
  }, [code, name, send]);

  return { snapshot, online, ended, error, heckle, heckleReadyAt, emotes, voice, send };
}
