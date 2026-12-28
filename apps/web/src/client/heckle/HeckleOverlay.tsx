import type { CSSProperties } from 'react';
import type { HeckleKind } from '../../shared/protocol.ts';
import { describeHeckle } from '../text.ts';
import type { Heckle } from '../useRoom.ts';

/** Tidak bisa disentuh dan hanya menutupi meja, jadi kartu di tangan dan tombol tetap bisa dipakai. */
export function HeckleOverlay({ heckle, youId, nameOf }: { heckle: Heckle | null; youId: string; nameOf: (id: string) => string }) {
  return (
    <div className="heckles" aria-live="polite">
      {heckle && (
        <div key={heckle.id} className={`heckle ${heckle.kind}`}
          style={{ '--x': `${heckle.x * 100}%`, '--y': `${heckle.y * 100}%` } as CSSProperties}>
          <HeckleArt kind={heckle.kind} />
          <span className="heckle-name">{describeHeckle(heckle.kind, heckle.playerId === youId, nameOf(heckle.playerId))}</span>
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
    case 'horn':
      return (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" d="M70 14c8 4 13 9 17 17M78 3c9 4 15 10 19 19" />
          <path fill="var(--red)" d="M9 85 46 27c3-5 9-5 13-1l15 15c4 4 4 10-1 13L15 91Z" />
          <path fill="var(--yellow)" d="m31 50.5 5.5-8.7 21.7 21.7-8.7 5.5Z" />
          <ellipse cx="62" cy="38" rx="21" ry="9" transform="rotate(45 62 38)" fill="#8f1018" />
          <path fill="none" stroke="var(--ink)" strokeWidth="8" strokeLinecap="round" d="m7 93 6-6" />
        </svg>
      );
  }
}
