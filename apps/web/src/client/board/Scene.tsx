import type { Card } from '@uh-no/rules';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DoubleSide, type Group, type InstancedMesh, type Mesh } from 'three';
import type { GameView, RoomEvent } from '../../shared/protocol.ts';
import { cardTexture, cssColor } from './cardTexture.ts';
import { AVATAR_TOP, DISCARD, DRAW_PILE, alongEdge, type BoardLayout, type Point } from './layout.ts';
import {
  arrowGeometry, bodyGeometry, cardGeometry, headGeometry, markerGeometry, scratch, stackGeometry, tableGeometry,
} from './models.tsx';
import type { Opponent } from './OpponentTag.tsx';
import { easeOut, mix, useAnimation } from './useAnimation.ts';

interface Props {
  layout: BoardLayout;
  game: GameView;
  event: RoomEvent | null;
  opponents: Opponent[];
  onSlow: () => void;
}

const FLIGHT_MS = 420;
const CARD_THICKNESS = 0.008;
const VISIBLE_DISCARDS = 4;
const MAX_FAN = 8;
const MAX_DRAWN_SHOWN = 4;
const ARROWS = 14;
const BODY_COLORS = [
  '#3f7f93', '#b0563f', '#6b5b95', '#5e8c4a', '#c98a2b', '#8a4a6d', '#4a6fa5', '#7d6b52', '#2f7d6b', '#a34a4a',
];

export function Scene({ layout, game, event, opponents, onSlow }: Props) {
  /** Dari mana kartu datang atau ke mana perginya; pemilik layar ada di depan meja. */
  const handOf = (playerId: string): Point => {
    const seat = layout.seats[opponents.findIndex((opponent) => opponent.id === playerId)];
    if (!seat) return [0, 0.6, layout.table.rz + 1.2];
    const [x, , z] = seat.position;
    return [x * 0.85, 0.5, z * 0.85];
  };

  return (
    <>
      <CameraRig layout={layout} />
      <SpeedCheck onSlow={onSlow} />
      <hemisphereLight args={['#ffffff', '#9db3aa', 2.2]} />
      <directionalLight position={[3, 8, 4]} intensity={1.6} />

      <Tabletop layout={layout} direction={game.direction} color={cssColor(game.activeColor)} />
      <DrawPile count={game.drawPileCount} />
      <DiscardPile top={game.topCard} event={event} handOf={handOf} />
      {event && <DrawnCards key={event.seq} event={event} players={game.seats.map((seat) => seat.id)} handOf={handOf} />}

      {opponents.map((opponent, i) => (
        <Avatar key={opponent.id} opponent={opponent} seat={layout.seats[i]!} won={game.result?.winnerId === opponent.id}
          color={BODY_COLORS[game.seats.findIndex((seat) => seat.id === opponent.id) % BODY_COLORS.length]!} />
      ))}
      <Fans layout={layout} opponents={opponents} />
    </>
  );
}

function CameraRig({ layout }: { layout: BoardLayout }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    camera.position.set(...layout.camera.position);
    camera.lookAt(...layout.camera.target);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, invalidate, layout]);
  return null;
}

const SAMPLE_FRAMES = 40;
/** Sekitar 22 fps. Mode hemat baterai iPhone membatasi 30 fps, dan itu masih dianggap lancar. */
const SLOW_FRAME_MS = 45;

/** Kalau animasinya tersendat: turunkan resolusi dulu, kalau masih berat baru lapor. */
function SpeedCheck({ onSlow }: { onSlow: () => void }) {
  const setDpr = useThree((state) => state.setDpr);
  const last = useRef(0);
  const samples = useRef<number[]>([]);
  const lowered = useRef(false);
  useFrame(() => {
    const now = performance.now();
    const gap = now - last.current;
    last.current = now;
    // Jeda panjang berarti meja memang sedang diam, bukan lambat.
    if (gap > 400) return;
    samples.current.push(gap);
    if (samples.current.length < SAMPLE_FRAMES) return;
    const median = samples.current.toSorted((a, b) => a - b)[SAMPLE_FRAMES / 2]!;
    samples.current = [];
    if (median < SLOW_FRAME_MS) return;
    if (lowered.current) return onSlow();
    lowered.current = true;
    setDpr(1);
  });
  return null;
}

function Tabletop({ layout, direction, color }: { layout: BoardLayout; direction: 1 | -1; color: string }) {
  const { rx, rz } = layout.table;
  const [board, inlay] = useMemo(() => [tableGeometry(rx, rz, 0.32), tableGeometry(rx - 0.22, rz - 0.22, 0.02)], [rx, rz]);
  useEffect(() => () => [board, inlay].forEach((geometry) => geometry.dispose()), [board, inlay]);

  const arrows = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const places = alongEdge(0, -Math.PI * 2, Array.from({ length: ARROWS }, (_, i) => (i + 0.5) / ARROWS), rx * 0.8, rz * 0.8);
    places.forEach(({ x, z, heading }, i) => {
      scratch.position.set(x, 0.03, z);
      // Tepi ditelusuri searah jarum jam dilihat dari atas, sama dengan arah giliran normal.
      scratch.rotation.set(0, heading + (direction === 1 ? 0 : Math.PI), 0);
      scratch.scale.setScalar(1);
      scratch.updateMatrix();
      arrows.current!.setMatrixAt(i, scratch.matrix);
    });
    arrows.current!.instanceMatrix.needsUpdate = true;
  }, [rx, rz, direction]);

  return (
    <>
      <mesh geometry={board}><meshLambertMaterial color="#b9834a" /></mesh>
      <mesh geometry={inlay} position-y={0.02}><meshLambertMaterial color="#dcae72" /></mesh>
      <instancedMesh ref={arrows} args={[arrowGeometry, undefined, ARROWS]} frustumCulled={false}>
        <meshBasicMaterial color={color} side={DoubleSide} />
      </instancedMesh>
    </>
  );
}

function DrawPile({ count }: { count: number }) {
  const height = Math.max(count, 1) * CARD_THICKNESS;
  if (count === 0) return null;
  return (
    <group position={[DRAW_PILE[0], 0.03, DRAW_PILE[2]]}>
      <mesh geometry={stackGeometry} scale-y={height}><meshLambertMaterial color="#e9e4ee" /></mesh>
      <mesh geometry={cardGeometry} position-y={height + 0.004} rotation-x={-Math.PI / 2}>
        <meshBasicMaterial map={cardTexture('back')} />
      </mesh>
    </group>
  );
}

interface Discard {
  key: number;
  card: Card;
  /** null kalau kartunya sudah ada di meja saat layar ini dibuka. */
  playerId: string | null;
}

/** Beberapa kartu buangan terakhir. Server hanya mengirim yang teratas, jadi sisanya diingat di sini. */
function DiscardPile({ top, event, handOf }: { top: Card; event: RoomEvent | null; handOf: (id: string) => Point }) {
  const [pile, setPile] = useState<Discard[]>([{ key: 0, card: top, playerId: null }]);
  const last = pile.at(-1)!;
  if (last.card.id !== top.id) {
    const played = event?.kind === 'play' && event.card?.id === top.id;
    const next = { key: last.key + 1, card: top, playerId: played ? event.playerId : null };
    // Tanpa kejadian buang berarti ronde baru atau baru tersambung lagi: mulai dari tumpukan kosong.
    setPile(played ? [...pile, next].slice(-VISIBLE_DISCARDS) : [next]);
  }
  return pile.map(({ key, card, playerId }, i) => (
    <DiscardedCard key={key} card={card} seed={key} level={i} from={playerId === null ? null : handOf(playerId)} />
  ));
}

function DiscardedCard({ card, seed, level, from }: { card: Card; seed: number; level: number; from: Point | null }) {
  const ref = useRef<Mesh>(null);
  // Tiap kartu jatuh agak miring, tapi tetap terbaca.
  const tilt = Math.sin(seed * 12.9) * 0.16;
  const [startX, startY, startZ] = from ?? DISCARD;
  // Titik awal dikunci saat kartu dilempar, supaya tidak melompat kalau susunan kursi berubah.
  const start = useRef([startX, startY, startZ] as const);
  useAnimation(seed, { duration: from ? FLIGHT_MS : 1 }, (t) => {
    const k = easeOut(t);
    const [x, y, z] = start.current;
    ref.current!.position.set(
      mix(x, DISCARD[0], k),
      mix(y, 0.035 + level * 0.012, k) + Math.sin(Math.PI * k) * 0.9,
      mix(z, DISCARD[2], k),
    );
    ref.current!.rotation.set(-Math.PI / 2, 0, mix(tilt + 2.4, tilt, k));
  });
  return (
    <mesh ref={ref} geometry={cardGeometry}>
      <meshBasicMaterial map={cardTexture(card)} side={DoubleSide} />
    </mesh>
  );
}

/** Kartu tertutup yang terbang dari dek ke pemain. Isinya tidak pernah diketahui layar ini. */
function DrawnCards({ event, players, handOf }: { event: RoomEvent; players: string[]; handOf: (id: string) => Point }) {
  const flights = event.kind === 'start'
    ? players.map((playerId, i) => ({ playerId, delay: i * 60 }))
    : event.drew.flatMap(({ playerId, count }) =>
        Array.from({ length: Math.min(count, MAX_DRAWN_SHOWN) }, (_, i) => ({ playerId, delay: i * 110 })));
  return flights.map(({ playerId, delay }, i) => <DrawnCard key={i} to={handOf(playerId)} delay={delay} />);
}

function DrawnCard({ to, delay }: { to: Point; delay: number }) {
  const ref = useRef<Mesh>(null);
  useAnimation(null, { duration: FLIGHT_MS, delay }, (t) => {
    const mesh = ref.current!;
    mesh.visible = t > 0 && t < 1;
    const k = easeOut(t);
    mesh.position.set(mix(DRAW_PILE[0], to[0], k), mix(0.9, to[1], k) + Math.sin(Math.PI * k) * 0.5, mix(DRAW_PILE[2], to[2], k));
    mesh.rotation.set(-Math.PI / 2, 0, k * 2);
    mesh.scale.setScalar(mix(1, 0.5, k));
  });
  return (
    <mesh ref={ref} geometry={cardGeometry} visible={false}>
      <meshBasicMaterial map={cardTexture('back')} side={DoubleSide} />
    </mesh>
  );
}

function Avatar({ opponent, seat, color, won }: {
  opponent: Opponent;
  seat: BoardLayout['seats'][number];
  color: string;
  won: boolean;
}) {
  const ref = useRef<Group>(null);
  const { isTurn, connected } = opponent;
  const hops = won ? 4 : isTurn ? 1 : 0;
  useAnimation(hops, { duration: won ? 1600 : 320 }, (t) => {
    ref.current!.position.y = hops && Math.abs(Math.sin(Math.PI * hops * t)) * 0.28;
  });
  return (
    <group position={[seat.position[0], 0, seat.position[2]]} rotation-y={seat.facing}>
      <group ref={ref}>
        <mesh geometry={bodyGeometry}><meshLambertMaterial color={connected ? color : '#a9b5b0'} /></mesh>
        <mesh geometry={headGeometry}>
          <meshLambertMaterial vertexColors color={connected ? '#ffffff' : '#b4c0bb'} />
        </mesh>
        {isTurn && (
          <mesh geometry={markerGeometry} position-y={AVATAR_TOP}><meshBasicMaterial color={cssColor('shout')} /></mesh>
        )}
      </group>
    </group>
  );
}

/** Semua kartu di tangan lawan digambar sekaligus. */
function Fans({ layout, opponents }: { layout: BoardLayout; opponents: Opponent[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    let index = 0;
    opponents.forEach(({ cardCount }, i) => {
      const { position: [x, , z], facing } = layout.seats[i]!;
      const shown = Math.min(cardCount, MAX_FAN);
      for (let n = 0; n < shown; n++) {
        const spread = n - (shown - 1) / 2;
        scratch.position.set(
          x + Math.sin(facing) * (0.5 + n * 0.012) + Math.cos(facing) * spread * 0.09,
          0.42 - Math.abs(spread) * 0.012,
          z + Math.cos(facing) * (0.5 + n * 0.012) - Math.sin(facing) * spread * 0.09,
        );
        scratch.rotation.set(-0.25, facing, -spread * 0.1, 'YXZ');
        scratch.scale.setScalar(0.3);
        scratch.updateMatrix();
        mesh.setMatrixAt(index++, scratch.matrix);
      }
    });
    scratch.rotation.order = 'XYZ';
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[cardGeometry, undefined, 10 * MAX_FAN]} frustumCulled={false}>
      <meshBasicMaterial map={cardTexture('back')} side={DoubleSide} />
    </instancedMesh>
  );
}

