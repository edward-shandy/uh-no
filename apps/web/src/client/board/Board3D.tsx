import { Canvas } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { EmoteBubble } from '../emote/emotes.tsx';
import { ColorIcon } from '../icons.tsx';
import { COLOR_NAMES, cardName } from '../text.ts';
import { PIXEL_RATIO, type Grade } from '../graphics.ts';
import { computeLayout, sightAt, type BoardLayout, type Frame } from './layout.ts';
import { CardCount, OpponentTag, opponentClass, opponentsOf, type BoardProps, type Opponent } from './OpponentTag.tsx';
import { Scene } from './Scene.tsx';
import { hasLooked, useLook, type Look } from './useLook.ts';
import { say } from '../i18n.ts';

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

  const look = useLook(ref, layout, game.turnId === view.youId && !game.result);

  return (
    <div className="board3d" ref={ref}>
      {layout && (
        <>
          <div className="board3d-canvas" style={{ left: -layout.frame.left, top: -layout.frame.top, width: layout.frame.screenWidth, height: layout.frame.screenHeight }}>
            <Canvas aria-hidden="true" flat shadows={grade !== 'low' && 'percentage'} frameloop="demand" dpr={[1, PIXEL_RATIO[grade]]}
              camera={{ manual: true }} gl={{ alpha: true, antialias: true }}>
              <Scene layout={layout} look={look} game={game} event={view.event} opponents={opponents} />
            </Canvas>
          </div>
          <Overlay layout={layout} look={look} game={game} opponents={opponents} onAct={onAct} />
        </>
      )}
    </div>
  );
}

/** Label dan tombol di atas meja. Hanya bagian ini yang dirender ulang saat kamu menoleh. */
function Overlay({ layout, look, game, opponents, onAct }: { layout: BoardLayout; look: Look; opponents: Opponent[] } & Pick<BoardProps, 'game' | 'onAct'>) {
  const yaw = useSyncExternalStore(look.subscribe, () => look.yaw);
  const { labels, drawPile, discard } = useMemo(() => sightAt(layout, yaw), [layout, yaw]);
  const spot = ({ x, y }: { x: number; y: number }) => {
    const hidden = !(x > 0 && x < layout.frame.width && y < layout.frame.height);
    return { left: hidden ? 0 : x, top: y, width: layout.cardWidth * 1.15, visibility: hidden ? 'hidden' : undefined } as const;
  };
  return (
    <>
      <section aria-label={say('Opponents')}>
        <p className="sr-only">{say('Direction of play')} {game.direction === 1 ? say('forward') : say('backward')}</p>
        <ul>
          {opponents.map((opponent, i) => {
            const { x, y, maxWidth, edge } = labels[i]!;
            if (!edge) return <li key={opponent.id} className={opponentClass(opponent)} style={{ left: x, top: y, maxWidth }}><OpponentTag opponent={opponent} /></li>;
            // Yang di luar pandangan tidak diberi papan nama. Hanya reaksinya yang mengintip, dan panah kalau itu gilirannya.
            return (
              <li key={opponent.id} className={`opponent beyond ${edge}`} style={{ left: x, top: y }}>
                <span className="sr-only">{opponent.name} <CardCount count={opponent.cardCount} /></span>
                <EmoteBubble playerId={opponent.id} />
                {opponent.isTurn && <button className="look-to" aria-label={say`Look at ${opponent.name}`} onClick={() => look.turnTo(layout.seats[i]!.yaw)} />}
              </li>
            );
          })}
        </ul>
      </section>
      {labels.some(({ edge }) => edge) && !hasLooked() && <p className="look-hint">{say('Drag to look around')}</p>}

      {!game.result && (
        <section aria-label={say('Table')}>
          <button className="spot" disabled={!game.options.draw} aria-label={say('Draw a card')} onClick={() => onAct({ type: 'draw' })} style={spot(drawPile)}>
            <span>{say('Draw')}</span>
          </button>
          <div className="spot" style={spot(discard)}>
            <span className="sr-only" role="img" aria-label={say`Top card: ${cardName(game.topCard)}`} />
            <span className={`color-tag ${game.activeColor}`}>
              <ColorIcon color={game.activeColor} /> {COLOR_NAMES[game.activeColor]}
            </span>
          </div>
        </section>
      )}
    </>
  );
}
