import { useEffect, useRef } from 'react';
import type { RoomView } from '../shared/protocol.ts';
import { soundCues } from './sound/cues.ts';
import { play } from './sound/player.ts';
import type { Heckle } from './useRoom.ts';

/** Bunyikan apa yang baru saja terjadi di room. */
export function useCues(view: RoomView | null, heckle: Heckle | null): void {
  const lastView = useRef<RoomView | null>(null);
  useEffect(() => {
    if (!view) return;
    play(...soundCues(lastView.current, view));
    lastView.current = view;
  }, [view]);

  useEffect(() => {
    if (heckle) play(heckle.kind);
  }, [heckle]);
}
