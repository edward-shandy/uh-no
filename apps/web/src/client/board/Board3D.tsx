import { Canvas } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ColorIcon } from '../icons.tsx';
import { COLOR_NAMES, cardName } from '../text.ts';
import { PIXEL_RATIO, type Grade } from '../graphics.ts';
import { FOV, computeLayout, type Frame } from './layout.ts';
import { OpponentTag, opponentClass, opponentsOf, type BoardProps } from './OpponentTag.tsx';
import { Scene } from './Scene.tsx';

/** Meja 3D, dengan nama dan tombol sebagai HTML di atasnya supaya tetap tajam, bisa disentuh, dan terbaca screen reader. */
export function Board3D({ view, game, onAct, grade }: BoardProps & { grade: Exclude<Grade, '2d'> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    const area = ref.current!;
    const screen = area.closest('main')!;
    const observer = new ResizeObserver(() => {
      const { width, height, left, top } = area.getBoundingClientRect();
      const outer = screen.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      setFrame({ width, height, left: left - outer.left, top: top - outer.top, screenWidth: outer.width, screenHeight: outer.height });
    });
    observer.observe(area);
    observer.observe(screen);
    return () => observer.disconnect();
  }, []);

  const opponents = opponentsOf({ view, game });
  const layout = useMemo(() => frame && computeLayout(opponents.length, frame), [opponents.length, frame]);

  return (
    <div className="board3d" ref={ref}>
      {layout && (
        <>
          <div className="board3d-canvas" style={{ left: -layout.frame.left, top: -layout.frame.top, width: layout.frame.screenWidth, height: layout.frame.screenHeight }}>
            <Canvas aria-hidden="true" flat shadows={grade !== 'low' && 'percentage'} frameloop="demand" dpr={[1, PIXEL_RATIO[grade]]}
              camera={{ fov: FOV, position: [...layout.camera.position], manual: true }} gl={{ alpha: true, antialias: true }}>
              <Scene layout={layout} game={game} event={view.event} opponents={opponents} />
            </Canvas>
          </div>

          <section aria-label="Lawan">
            <p className="sr-only">Arah giliran {game.direction === 1 ? 'maju' : 'mundur'}</p>
            <ul>
              {opponents.map((opponent, i) => {
                const { x, y, maxWidth } = layout.seats[i]!.label;
                return (
                  <li key={opponent.id} className={opponentClass(opponent)} style={{ left: x, top: y, maxWidth: opponent.catchable ? undefined : maxWidth }}>
                    <OpponentTag opponent={opponent} onAct={onAct} />
                  </li>
                );
              })}
            </ul>
          </section>

          {!game.result && (
            <section aria-label="Meja">
              <button className="spot" disabled={!game.options.draw} aria-label="Ambil kartu" onClick={() => onAct({ type: 'draw' })}
                style={{ left: layout.drawPile.x, top: layout.drawPile.y, width: layout.cardWidth * 1.15 }}>
                <span>Ambil</span>
              </button>
              <div className="spot" style={{ left: layout.discard.x, top: layout.discard.y, width: layout.cardWidth * 1.15 }}>
                <span className="sr-only" role="img" aria-label={`Kartu teratas: ${cardName(game.topCard)}`} />
                <span className={`color-tag ${game.activeColor}`}>
                  <ColorIcon color={game.activeColor} /> {COLOR_NAMES[game.activeColor]}
                </span>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
