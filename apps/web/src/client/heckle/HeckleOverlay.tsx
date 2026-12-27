import type { CSSProperties } from 'react';
import type { HeckleKind } from '../../shared/protocol.ts';
import { HECKLE_EVENTS } from '../text.ts';
import type { Heckle } from '../useRoom.ts';

/** Tidak bisa disentuh dan hanya menutupi meja, jadi kartu di tangan dan tombol tetap bisa dipakai. */
export function HeckleOverlay({ heckle, nameOf }: { heckle: Heckle | null; nameOf: (id: string) => string }) {
  return (
    <div className="heckles" aria-live="polite">
      {heckle && (
        <div key={heckle.id} className={`heckle ${heckle.kind}`}
          style={{ '--x': `${heckle.x * 100}%`, '--y': `${heckle.y * 100}%` } as CSSProperties}>
          <HeckleArt kind={heckle.kind} />
          <span className="heckle-name">{nameOf(heckle.playerId)} {HECKLE_EVENTS[heckle.kind]}</span>
        </div>
      )}
    </div>
  );
}

function HeckleArt({ kind }: { kind: HeckleKind }) {
  switch (kind) {
    case 'tomato':
      return (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path fill="var(--red)" d="M50 14c9 0 10 9 18 9s14-9 19-3-3 13 0 20 12 6 11 14-12 6-15 13 5 15-2 20-14-4-21-1-7 13-15 12-7-11-14-14-16 5-20-1 5-13 2-20-12-8-10-15 12-4 16-11-3-14 4-19 13 5 18 2 3-6 9-6Z" />
          <g fill="#e8644f"><circle cx="44" cy="44" r="13" /><circle cx="64" cy="58" r="8" /></g>
          <g fill="var(--yellow)"><circle cx="40" cy="42" r="2" /><circle cx="48" cy="40" r="2" /><circle cx="45" cy="50" r="2" /><circle cx="63" cy="58" r="2" /></g>
          <g fill="var(--red)"><circle cx="8" cy="30" r="4" /><circle cx="93" cy="78" r="5" /><circle cx="30" cy="95" r="3" /></g>
        </svg>
      );
    case 'smoke':
      return (
        <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g fill="#8d9a95">
            {[[25, 62, 30], [65, 40, 32], [70, 80, 28], [105, 58, 34], [140, 36, 29], [145, 78, 31], [180, 56, 30]].map(([cx, cy, r]) => (
              <circle key={cx} cx={cx} cy={cy} r={r} />
            ))}
          </g>
        </svg>
      );
    case 'pan':
      return (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <g fill="none" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round">
            <path d="M14 22 6 14M32 13 29 3M70 13 74 3M86 22 94 15" />
          </g>
          <circle cx="50" cy="48" r="30" fill="var(--wild)" />
          <circle cx="50" cy="48" r="22" fill="#4a3f56" />
          <rect x="44" y="74" width="12" height="26" rx="6" fill="#b9834a" />
        </svg>
      );
  }
}
