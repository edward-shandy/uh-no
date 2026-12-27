import { Canvas } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IngredientIcon } from '../icons.tsx';
import { COLOR_NAMES, cardName } from '../text.ts';
import { PIXEL_RATIO, type Grade } from '../graphics.ts';
import { FOV, computeLayout } from './layout.ts';
import { OpponentTag, opponentClass, opponentsOf, type BoardProps } from './OpponentTag.tsx';
import { Scene } from './Scene.tsx';

/** Meja 3D, dengan nama dan tombol sebagai HTML di atasnya supaya tetap tajam, bisa disentuh, dan terbaca screen reader. */
export function Board3D({ view, game, onAct, grade }: BoardProps & { grade: Exclude<Grade, '2d'> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  const opponents = opponentsOf({ view, game });
  const layout = useMemo(() => size && computeLayout(opponents.length, size.width, size.height), [opponents.length, size]);

  return (
    <div className="board3d" ref={ref}>
      {layout && (
        <>
          <Canvas className="board3d-canvas" aria-hidden="true" flat frameloop="demand" dpr={[1, PIXEL_RATIO[grade]]}
            camera={{ fov: FOV, position: [...layout.camera.position] }} gl={{ alpha: true, antialias: true }}>
            <Scene layout={layout} game={game} event={view.event} opponents={opponents} />
          </Canvas>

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
                  <IngredientIcon color={game.activeColor} /> {COLOR_NAMES[game.activeColor]}
                </span>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
