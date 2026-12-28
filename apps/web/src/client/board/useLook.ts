import { useEffect, useState, type RefObject } from 'react';
import type { BoardLayout } from './layout.ts';

/** Ke mana kamu sedang menoleh. Dibaca langsung oleh kamera, supaya meja tidak dirender ulang di tiap gerakan. */
export interface Look {
  yaw: number;
  /** Kepalanya masih bergerak. */
  readonly moving: boolean;
  /** Menoleh pelan-pelan ke arah ini. */
  turnTo: (yaw: number) => void;
  subscribe: (listener: () => void) => () => void;
}

const LOOKED = 'uh-no:looked';
/** Yang sudah pernah menoleh tidak perlu diberi tahu caranya lagi. */
export const hasLooked = () => localStorage.getItem(LOOKED) !== null;

/** Geser selebar ini untuk menoleh sekitar 90°. */
const FULL_DRAG = 520;
/** Sesudah dilepas, kepala masih bergerak sebentar searah geserannya. */
const COAST_MS = 110;
const SETTLE_MS = 70;
/** Geseran yang lebih pendek dari ini dianggap ketukan. */
const TAP = 6;
const KEY_STEP = 0.3;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function createLook() {
  const listeners = new Set<() => void>();
  let target = 0;
  let limit = 0;
  let last = 0;
  let frame = 0;
  const step = (now: number) => {
    const share = 1 - Math.exp(-Math.min(now - last, 100) / SETTLE_MS);
    last = now;
    look.yaw += (target - look.yaw) * share;
    if (reducedMotion.matches || Math.abs(target - look.yaw) < 0.0005) look.yaw = target;
    frame = look.yaw === target ? 0 : requestAnimationFrame(step);
    for (const listener of listeners) listener();
  };
  const look = {
    yaw: 0,
    get target() { return target; },
    get moving() { return frame !== 0; },
    turnTo(yaw: number) {
      target = Math.min(Math.max(yaw, -limit), limit);
      if (frame || target === look.yaw) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    },
    setLimit(value: number) {
      limit = value;
      look.turnTo(target);
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
  return look;
}

/** Geser layar ke kanan atau kiri, atau tekan panah, untuk melihat ke arah sana. Saat giliranmu, pandangan kembali ke tumpukan kartu. */
export function useLook(area: RefObject<HTMLElement | null>, layout: BoardLayout | null, isMyTurn: boolean): Look {
  const [look] = useState(createLook);
  const maxYaw = layout?.maxYaw ?? 0;
  useEffect(() => look.setLimit(maxYaw), [look, maxYaw]);
  useEffect(() => {
    if (isMyTurn) look.turnTo(0);
  }, [look, isMyTurn]);

  useEffect(() => {
    const screen = area.current!.closest('main')!;
    const stop = new AbortController();
    const { signal } = stop;
    let drag: { id: number; x: number; from: number; at: number; speed: number; moved: boolean } | null = null;

    screen.addEventListener('pointerdown', (event) => {
      if (drag || event.button !== 0 || (event.target as Element).closest('button, a, input, dialog')) return;
      drag = { id: event.pointerId, x: event.clientX, from: look.target, at: event.timeStamp, speed: 0, moved: false };
    }, { signal });
    addEventListener('pointermove', (event) => {
      if (event.pointerId !== drag?.id) return;
      const moved = event.clientX - drag.x;
      if (!drag.moved && Math.abs(moved) < TAP) return;
      if (!drag.moved) localStorage.setItem(LOOKED, '1');
      drag.moved = true;
      const yaw = drag.from + (moved / FULL_DRAG) * (Math.PI / 2);
      drag.speed = (yaw - look.target) / Math.max(event.timeStamp - drag.at, 1);
      drag.at = event.timeStamp;
      look.turnTo(yaw);
    }, { signal });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      addEventListener(end, (event) => {
        if (event.pointerId !== drag?.id) return;
        if (drag.moved && event.timeStamp - drag.at < 60) look.turnTo(look.target + drag.speed * COAST_MS);
        drag = null;
      }, { signal });
    }
    addEventListener('keydown', ({ key, target }) => {
      const side = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
      if (side && !(target as Element).closest('input, select, textarea, dialog, [role="radiogroup"]')) look.turnTo(look.target + side * KEY_STEP);
    }, { signal });
    return () => {
      stop.abort();
      look.stop();
    };
  }, [area, look]);
  return look;
}
