import type { Card } from '@uh-no/rules';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackSide, Color, DoubleSide, type Group, type InstancedMesh, type Mesh, type PerspectiveCamera } from 'three';
import type { GameView, RoomEvent } from '../../shared/protocol.ts';
import { LOOK_COLORS, PEOPLE } from '../avatar/looks.ts';
import { stepDown } from '../graphics.ts';
import { cardEdges, cardTexture, cssColor, wood } from './cardTexture.ts';
import { AVATAR_TOP, DISCARD, DRAW_PILE, alongEdge, type BoardLayout, type Point } from './layout.ts';
import {
  arrowGeometry, bodyGeometry, cardGeometry, fistGeometry, headGeometry, markerGeometry, scratch, stackGeometry, tableGeometry,
} from './models.tsx';
import type { Opponent } from './OpponentTag.tsx';
import { easeOut, mix, useAnimation, wasMoving } from './useAnimation.ts';

interface Props {
  layout: BoardLayout;
  game: GameView;
  event: RoomEvent | null;
  opponents: Opponent[];
}

const FLIGHT_MS = 420;
const CARD_THICKNESS = 0.008;
const VISIBLE_DISCARDS = 4;
/** Penonton melihat satu meja penuh sebagai lawan. */
const MAX_OPPONENTS = 10;
const MAX_FAN = 8;
const MAX_DRAWN_SHOWN = 4;
const ARROWS = 14;

const paint = new Color();

export function Scene({ layout, game, event, opponents }: Props) {
  /** Dari mana kartu datang atau ke mana perginya. */
  const handOf = (playerId: string): Point => {
    const seat = layout.seats[opponents.findIndex((opponent) => opponent.id === playerId)];
    if (!seat) return layout.hand;
    const [x, , z] = seat.position;
    return [x * 0.85, 0.5, z * 0.85];
  };

  return (
    <>
      <CameraRig layout={layout} />
      <SpeedCheck />
      <Lamp layout={layout} />
      <Floor />

      <Tabletop layout={layout} direction={game.direction} />
      <DrawPile count={game.drawPileCount} />
      <DiscardPile top={game.topCard} event={event} handOf={handOf} />
      {event && <DrawnCards key={event.seq} event={event} players={game.seats.map((seat) => seat.id)} handOf={handOf} />}

      {opponents.map((opponent, i) => (
        <Avatar key={opponent.id} opponent={opponent} seat={layout.seats[i]!} won={game.result?.winnerId === opponent.id} />
      ))}
      <Fans layout={layout} opponents={opponents} />
    </>
  );
}

function CameraRig({ layout }: { layout: BoardLayout }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    camera.position.set(...layout.camera.position);
    camera.lookAt(...layout.camera.target);
    camera.updateMatrixWorld();
    // Kamera membingkai para pemain saja; sisa layar melanjutkan pemandangan yang sama.
    const { width, height, left, top, screenWidth, screenHeight } = layout.frame;
    camera.setViewOffset(width, height, -left, -top, screenWidth, screenHeight);
    invalidate();
  }, [camera, invalidate, layout]);
  return null;
}

/** Lampu utama ada di belakang kiri, supaya bayangan pemain dan kartu jatuh ke arahmu. */
function Lamp({ layout }: { layout: BoardLayout }) {
  const { rx, rz } = layout.table;
  const reach = Math.max(rx, rz) + 2.5;
  return (
    <>
      <hemisphereLight args={['#ffffff', '#a39fb0', 1.6]} />
      <directionalLight position={[2, 4, 7]} intensity={0.9} />
      <directionalLight position={[-4.5, 9, -3.5]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} shadow-radius={5} shadow-bias={-0.002}
        shadow-normalBias={0.03} shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} />
    </>
  );
}

/** Lantainya sendiri tidak digambar, hanya bayangan di atasnya. Warnanya datang dari latar halaman. */
function Floor() {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.6} receiveShadow>
      <planeGeometry args={[60, 60]} />
      <shadowMaterial opacity={0.28} />
    </mesh>
  );
}

/** Dinilai setelah animasi sebanyak ini gambar atau selama ini, supaya perangkat yang sangat lambat tidak menunggu lama. */
const SAMPLE_FRAMES = 40;
const SAMPLE_MS = 3000;
/** Jeda yang lebih panjang dihitung segini saja: bisa jadi halamannya sempat disembunyikan. */
const MAX_GAP_MS = 500;
/** Sekitar 22 fps. Mode hemat baterai iPhone membatasi 30 fps, dan itu masih dianggap lancar. */
const SLOW_FRAME_MS = 45;
/** Sekitar 11 fps: turun satu tingkat tidak akan cukup. */
const VERY_SLOW_FRAME_MS = 90;

/** Ukur kelancaran animasi, dan turunkan grafiknya kalau tersendat. */
function SpeedCheck() {
  const last = useRef(0);
  const samples = useRef<number[]>([]);
  useFrame(() => {
    const now = performance.now();
    const gap = Math.min(now - last.current, MAX_GAP_MS);
    last.current = now;
    if (!wasMoving()) return;
    samples.current.push(gap);
    const total = samples.current.reduce((sum, sample) => sum + sample, 0);
    if (samples.current.length < SAMPLE_FRAMES && total < SAMPLE_MS) return;
    const median = samples.current.toSorted((a, b) => a - b)[samples.current.length >> 1]!;
    samples.current = [];
    if (median >= SLOW_FRAME_MS) stepDown(median >= VERY_SLOW_FRAME_MS);
  });
  return null;
}

function Tabletop({ layout, direction }: { layout: BoardLayout; direction: 1 | -1 }) {
  const { rx, rz } = layout.table;
  const board = useMemo(() => tableGeometry(rx, rz), [rx, rz]);
  useEffect(() => () => board.dispose(), [board]);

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
      <mesh geometry={board} castShadow receiveShadow>
        <meshLambertMaterial attach="material-0" map={wood} />
        <meshLambertMaterial attach="material-1" color="#6b4128" />
      </mesh>
      <instancedMesh ref={arrows} args={[arrowGeometry, undefined, ARROWS]} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.8} side={DoubleSide} />
      </instancedMesh>
    </>
  );
}

function DrawPile({ count }: { count: number }) {
  const height = Math.max(count, 1) * CARD_THICKNESS;
  if (count === 0) return null;
  return (
    <group position={[DRAW_PILE[0], 0.03, DRAW_PILE[2]]}>
      <mesh geometry={stackGeometry} scale-y={height} castShadow receiveShadow><meshLambertMaterial map={cardEdges()} /></mesh>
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
    <mesh ref={ref} geometry={cardGeometry} castShadow>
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
    <mesh ref={ref} geometry={cardGeometry} visible={false} castShadow>
      <meshBasicMaterial map={cardTexture('back')} side={DoubleSide} />
    </mesh>
  );
}

function Avatar({ opponent, seat, won }: { opponent: Opponent; seat: BoardLayout['seats'][number]; won: boolean }) {
  const ref = useRef<Group>(null);
  const { isTurn, connected, look } = opponent;
  const hops = won ? 4 : isTurn ? 1 : 0;
  useAnimation(hops, { duration: won ? 1600 : 320 }, (t) => {
    ref.current!.position.y = hops && Math.abs(Math.sin(Math.PI * hops * t)) * 0.28;
  });
  return (
    <group position={[seat.position[0], 0, seat.position[2]]} rotation-y={seat.facing}>
      <group ref={ref}>
        <mesh geometry={bodyGeometry} castShadow receiveShadow><meshLambertMaterial color={connected ? LOOK_COLORS[look.index]! : '#aeb0ba'} /></mesh>
        <mesh geometry={headGeometry(look)} castShadow>
          <meshLambertMaterial vertexColors color={connected ? '#ffffff' : '#b9bbc4'} />
        </mesh>
        {isTurn && (
          <group position-y={AVATAR_TOP}>
            <mesh geometry={markerGeometry}><meshBasicMaterial color="#ffffff" /></mesh>
            {/* Garis tepi gelap, supaya terlihat di ruangan warna apa pun. */}
            <mesh geometry={markerGeometry} scale={1.3}><meshBasicMaterial color={cssColor('ink')} side={BackSide} /></mesh>
          </group>
        )}
      </group>
    </group>
  );
}

/** Semua kartu di tangan lawan digambar sekaligus, begitu juga tangannya. */
function Fans({ layout, opponents }: { layout: BoardLayout; opponents: Opponent[] }) {
  const ref = useRef<InstancedMesh>(null);
  const fists = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    let index = 0;
    opponents.forEach(({ cardCount, look }, i) => {
      const { position: [x, , z], facing } = layout.seats[i]!;
      scratch.position.set(x + Math.sin(facing) * 0.64, 0.24, z + Math.cos(facing) * 0.64);
      scratch.rotation.set(0, facing, 0);
      scratch.scale.setScalar(1);
      scratch.updateMatrix();
      fists.current!.setMatrixAt(i, scratch.matrix);
      fists.current!.setColorAt(i, paint.set(look.kind === 'bot' ? '#aab0bf' : PEOPLE[look.index]!.skin));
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
    fists.current!.count = opponents.length;
    fists.current!.instanceMatrix.needsUpdate = true;
    if (fists.current!.instanceColor) fists.current!.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ref} args={[cardGeometry, undefined, MAX_OPPONENTS * MAX_FAN]} frustumCulled={false} castShadow>
        <meshBasicMaterial map={cardTexture('back')} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={fists} args={[fistGeometry, undefined, MAX_OPPONENTS]} frustumCulled={false} castShadow>
        <meshLambertMaterial />
      </instancedMesh>
    </>
  );
}

