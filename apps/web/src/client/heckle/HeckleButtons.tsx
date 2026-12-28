import { HECKLE_KINDS, type HeckleKind } from '../../shared/protocol.ts';
import { HECKLE_ACTIONS } from '../text.ts';
import { useNow } from '../useNow.ts';
import { say } from '../i18n.ts';

/** Untuk penonton: mengganggu meja. Hanya tampilan dan suara, tidak pernah mengubah permainan. */
export function HeckleButtons({ readyAt, onHeckle }: { readyAt: number; onHeckle: (kind: HeckleKind) => void }) {
  const wait = Math.ceil((readyAt - useNow(250)) / 1000);
  return (
    <>
      <div className="heckle-buttons" role="group" aria-label={say('Heckle the table')}>
        {HECKLE_KINDS.map((kind) => (
          <button key={kind} className="button" disabled={wait > 0} onClick={() => onHeckle(kind)}>{HECKLE_ACTIONS[kind]}</button>
        ))}
      </div>
      <p className="hint">{wait > 0 ? say`You can heckle again in ${wait} s.` : say('Everyone at the table will see it.')}</p>
    </>
  );
}
