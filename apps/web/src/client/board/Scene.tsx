import type { Card } from '@uh-no/rules';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BackSide, Color, DoubleSide, NoBlending, type Group, type InstancedMesh, type Mesh, type PerspectiveCamera } from 'three';
import type { GameView, RoomEvent } from '../../shared/protocol.ts';
import { LOOK_COLORS, PEOPLE } from '../avatar/looks.ts';
import { stepDown } from '../graphics.ts';
import { cardEdges, cardTexture, cssColor } from './cardTexture.ts';
import { restingPlace, useDiscards } from './discards.ts';
import { AVATAR_SIZE, AVATAR_TOP, CARD, TABLE, alongEdge, handAt, type BoardLayout, type Point } from './layout.ts';
import {
  arrowGeometry, bodyGeometry, cardGeometry, chairGeometry, floorGeometry, gripGeometry, headGeometry, markerGeometry, scratch, stackGeometry,
  tableGeometry,
} from './models.tsx';
import type { Opponent } from './OpponentTag.tsx';
import { roomGeometry, roomTexture } from './room.ts';
import { easeOut, keepMoving, mix, useAnimation, wasMoving } from './useAnimation.ts';
import { setFps } from '../pulse/store.ts';
import type { Look } from './useLook.ts';

interface Props {
  layout: BoardLayout;
  look: Look;
  game: GameView;
  event: RoomEvent | null;
  opponents: Opponent[];
}

const FLIGHT_MS = 420;
const THROW_MS = 620;
/** Di bagian ini dari lemparan, kartunya menyentuh meja. */
const LANDS_AT = 0.68;
const CARD_THICKNESS = 0.0032;
/** Penonton melihat satu meja penuh sebagai lawan. */
const MAX_OPPONENTS = 10;
const MAX_FAN = 8;
const MAX_DRAWN_SHOWN = 4;
const ARROWS = 14;

const paint = new Color();

export function Scene({ layout, look, game, event, opponents }: Props) {
  /** Dari mana kartu datang atau ke mana perginya. */
  const handOf = (playerId: string): Point => {
    const seat = layout.seats[opponents.findIndex((opponent) => opponent.id === playerId)];
    if (!seat) return handAt(layout, look.yaw);
    const [x, , z] = seat.position;
    return [x * 0.85, 0.5, z * 0.85];
  };

  return (
    <>
      <CameraRig layout={layout} look={look} />
      <SpeedCheck />
      <Lamp />
      {/* Digambar paling dulu, karena dindingnya tembus ke warna halaman. */}
      <mesh geometry={roomGeometry} position={layout.camera.position} renderOrder={-2} frustumCulled={false}>
        <meshBasicMaterial map={roomTexture} blending={NoBlending} premultipliedAlpha depthWrite={false} />
      </mesh>
      <Table direction={game.direction} />
      <Chairs layout={layout} />
      <DrawPile at={layout.piles.draw} count={game.drawPileCount} />
      <DiscardPile at={layout.piles.discard} top={game.topCard} event={event} handOf={handOf} />
      {event && <DrawnCards key={event.seq} from={layout.piles.draw} event={event} players={game.seats.map((seat) => seat.id)} handOf={handOf} />}

      {opponents.map((opponent, i) => (
        <Avatar key={opponent.id} opponent={opponent} seat={layout.seats[i]!} won={game.result?.winnerId === opponent.id} />
      ))}
      <Fans layout={layout} opponents={opponents} />
    </>
  );
}

function CameraRig({ layout, look }: { layout: BoardLayout; look: Look }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    const { position, pitch, focal, center } = layout.camera;
    const { left, top, screenWidth, screenHeight } = layout.frame;
    camera.position.set(...position);
    camera.fov = (Math.atan(screenHeight / 2 / focal) * 360) / Math.PI;
    camera.aspect = screenWidth / screenHeight;
    camera.near = 0.3;
    camera.far = 40;
    camera.setViewOffset(screenWidth, screenHeight, screenWidth / 2 - left - center.x, screenHeight / 2 - top - center.y, screenWidth, screenHeight);
    const turn = () => {
      camera.rotation.set(-pitch, -look.yaw, 0, 'YXZ');
      invalidate();
    };
    turn();
    return look.subscribe(turn);
  }, [camera, invalidate, layout, look]);
  useFrame(() => {
    if (look.moving) keepMoving(invalidate);
  });
  return null;
}

/** Lampu utama ada di belakang kiri, supaya bayangan pemain dan kartu jatuh ke arahmu. */
function Lamp() {
  const reach = TABLE.rx + 2.5;
  return (
    <>
      <hemisphereLight args={['#ffffff', '#a39fb0', 1.6]} />
      <directionalLight position={[2, 4, 7]} intensity={0.9} />
      <directionalLight position={[-4.5, 9, -3.5]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} shadow-radius={5} shadow-bias={-0.002}
        shadow-normalBias={0.03} shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} />
    </>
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

/** Angka FPS diperbarui tiap gerakan selama ini. Meja yang diam tidak digambar, jadi tidak ikut dihitung. */
const FPS_MS = 800;
/** Meja yang baru dibuka selalu tersendat sebentar, dan angkanya akan tertinggal di layar sampai ada gerakan lagi. */
const WARM_UP_MS = 1500;

/** Ukur kelancaran animasi, tampilkan, dan turunkan grafiknya kalau tersendat. */
function SpeedCheck() {
  const last = useRef(0);
  const samples = useRef<number[]>([]);
  const recent = useRef({ frames: 0, ms: 0 });
  const warmAt = useRef(Infinity);
  useEffect(() => {
    warmAt.current = performance.now() + WARM_UP_MS;
    return () => setFps(null);
  }, []);
  useFrame(() => {
    const now = performance.now();
    const gap = Math.min(now - last.current, MAX_GAP_MS);
    last.current = now;
    if (!wasMoving()) return;
    samples.current.push(gap);
    if (now > warmAt.current) {
      recent.current.frames++;
      recent.current.ms += gap;
    }
    if (recent.current.ms >= FPS_MS) {
      setFps(Math.round((recent.current.frames * 1000) / recent.current.ms));
      recent.current = { frames: 0, ms: 0 };
    }
    const total = samples.current.reduce((sum, sample) => sum + sample, 0);
    if (samples.current.length < SAMPLE_FRAMES && total < SAMPLE_MS) return;
    const median = samples.current.toSorted((a, b) => a - b)[samples.current.length >> 1]!;
    samples.current = [];
    if (median >= SLOW_FRAME_MS) stepDown(median >= VERY_SLOW_FRAME_MS);
  });
  return null;
}

function Table({ direction }: { direction: 1 | -1 }) {
  const { rx, rz } = TABLE;
  const table = useMemo(() => tableGeometry(rx, rz), [rx, rz]);
  useEffect(() => () => table.dispose(), [table]);

  const arrows = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const places = alongEdge(0, -Math.PI * 2, Array.from({ length: ARROWS }, (_, i) => (i + 0.5) / ARROWS), rx - 1.1, rz - 1.1);
    places.forEach(({ x, z, heading }, i) => {
      scratch.position.set(x, 0.012, z);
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
      {/* Mejanya sudah ada di gambar: di sini cukup menutupi yang ada di baliknya, lalu menerima bayangan. */}
      <mesh geometry={table} renderOrder={-1}><meshBasicMaterial colorWrite={false} /></mesh>
      <mesh geometry={table} receiveShadow><shadowMaterial opacity={0.42} polygonOffset polygonOffsetFactor={-1} /></mesh>
      <mesh geometry={floorGeometry} receiveShadow><shadowMaterial opacity={0.4} /></mesh>
      <instancedMesh ref={arrows} args={[arrowGeometry, undefined, ARROWS]} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} side={DoubleSide} />
      </instancedMesh>
    </>
  );
}

/** Kursi semua pemain, sekali gambar. */
function Chairs({ layout }: { layout: BoardLayout }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    layout.seats.forEach(({ position, facing }, i) => {
      scratch.position.set(...position);
      scratch.rotation.set(0, facing, 0);
      scratch.scale.setScalar(AVATAR_SIZE);
      scratch.updateMatrix();
      ref.current!.setMatrixAt(i, scratch.matrix);
    });
    ref.current!.count = layout.seats.length;
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [layout]);
  return (
    <instancedMesh ref={ref} args={[chairGeometry, undefined, MAX_OPPONENTS]} frustumCulled={false} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.5} />
    </instancedMesh>
  );
}

function DrawPile({ at, count }: { at: Point; count: number }) {
  const height = Math.max(count, 1) * CARD_THICKNESS;
  if (count === 0) return null;
  return (
    <group position={[at[0], 0.005, at[2]]} rotation-y={0.07}>
      <mesh geometry={stackGeometry} scale-y={height} castShadow receiveShadow><meshLambertMaterial map={cardEdges()} /></mesh>
      <mesh geometry={cardGeometry} position-y={height + 0.004} rotation-x={-Math.PI / 2}>
        <meshBasicMaterial map={cardTexture('back')} />
      </mesh>
    </group>
  );
}

function DiscardPile({ at, top, event, handOf }: { at: Point; top: Card; event: RoomEvent | null; handOf: (id: string) => Point }) {
  const pile = useDiscards(top, event);
  return pile.map(({ key, card, playerId }, i) => (
    <DiscardedCard key={key} at={at} card={card} place={key} level={i} shaded={i >= pile.length - 3} from={playerId === null ? null : handOf(playerId)} />
  ));
}

/** Dilempar berputar, mendarat, lalu masih meluncur sedikit sebelum diam. */
function DiscardedCard({ at, card, place, level, shaded, from }: { at: Point; card: Card; place: number; level: number; shaded: boolean; from: Point | null }) {
  const ref = useRef<Mesh>(null);
  const [startX, startY, startZ] = from ?? at;
  // Titik awal dikunci saat kartu dilempar, supaya tidak melompat kalau susunan kursi berubah.
  const start = useRef([startX, startY, startZ] as const);
  const rest = restingPlace(place);
  const turn = (rest.degrees * Math.PI) / 180;
  useAnimation(place, { duration: from ? THROW_MS : 1 }, (t) => {
    const [x, y, z] = start.current;
    const flight = Math.min(t / LANDS_AT, 1);
    const slide = easeOut(Math.max((t - LANDS_AT) / (1 - LANDS_AT), 0));
    const k = easeOut(flight) * 0.93 + slide * 0.07;
    ref.current!.position.set(
      mix(x, at[0] + rest.x * CARD.width, k),
      mix(y, 0.012 + level * 0.008, easeOut(flight)) + Math.sin(Math.PI * flight) * 0.5,
      mix(z, at[2] + rest.y * CARD.width, k),
    );
    ref.current!.rotation.set(-Math.PI / 2 + Math.sin(Math.PI * flight) * 0.55, 0, turn + (1 - k) * 4.2 * Math.sign(turn));
  });
  return (
    <mesh ref={ref} geometry={cardGeometry} castShadow={shaded}>
      <meshBasicMaterial map={cardTexture(card)} side={DoubleSide} />
    </mesh>
  );
}

/** Kartu tertutup yang terbang dari dek ke pemain. Isinya tidak pernah diketahui layar ini. */
function DrawnCards({ from, event, players, handOf }: { from: Point; event: RoomEvent; players: string[]; handOf: (id: string) => Point }) {
  const flights = event.kind === 'start'
    ? players.map((playerId, i) => ({ playerId, delay: i * 60 }))
    : event.drew.flatMap(({ playerId, count }) =>
        Array.from({ length: Math.min(count, MAX_DRAWN_SHOWN) }, (_, i) => ({ playerId, delay: i * 110 })));
  return flights.map(({ playerId, delay }, i) => <DrawnCard key={i} from={from} to={handOf(playerId)} delay={delay} />);
}

function DrawnCard({ from, to, delay }: { from: Point; to: Point; delay: number }) {
  const ref = useRef<Mesh>(null);
  useAnimation(null, { duration: FLIGHT_MS, delay }, (t) => {
    const mesh = ref.current!;
    mesh.visible = t > 0 && t < 1;
    const k = easeOut(t);
    mesh.position.set(mix(from[0], to[0], k), mix(0.4, to[1], k) + Math.sin(Math.PI * k) * 0.5, mix(from[2], to[2], k));
    mesh.rotation.set(-Math.PI / 2, 0, k * 2);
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
    <group position={seat.position} rotation-y={seat.facing} scale={AVATAR_SIZE}>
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

/** Kipas kartu lawan: seberapa jauh dan setinggi apa di depan badannya, jarak antarkartunya, dan miringnya ke belakang. */
const FAN_OUT = 0.48;
const FAN_UP = 0.6;
const FAN_STEP = 0.012;
const FAN_LEAN = -0.25;

/** Semua kartu di tangan lawan digambar sekaligus, begitu juga tangannya. */
function Fans({ layout, opponents }: { layout: BoardLayout; opponents: Opponent[] }) {
  const ref = useRef<InstancedMesh>(null);
  const grips = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    let index = 0;
    opponents.forEach(({ cardCount, look }, i) => {
      const { position: [x, y, z], facing } = layout.seats[i]!;
      const [ahead, across] = [{ x: Math.sin(facing), z: Math.cos(facing) }, { x: Math.cos(facing), z: -Math.sin(facing) }];
      const place = (out: number, side: number, up: number) => scratch.position.set(x + ahead.x * out + across.x * side, y + up, z + ahead.z * out + across.z * side);
      const shown = Math.min(cardCount, MAX_FAN);
      scratch.scale.setScalar(1);
      for (let n = 0; n < shown; n++) {
        const spread = n - (shown - 1) / 2;
        place(FAN_OUT + n * FAN_STEP, spread * 0.075, FAN_UP - Math.abs(spread) * 0.012);
        scratch.rotation.set(FAN_LEAN, facing, -spread * 0.1, 'YXZ');
        scratch.updateMatrix();
        mesh.setMatrixAt(index++, scratch.matrix);
      }
      // Tepi bawah kartu terdepan
      const half = CARD.height / 2;
      place(FAN_OUT + (shown - 1) * FAN_STEP - Math.sin(FAN_LEAN) * half, 0, FAN_UP - Math.cos(FAN_LEAN) * half);
      scratch.rotation.set(FAN_LEAN, facing, 0, 'YXZ');
      scratch.updateMatrix();
      grips.current!.setMatrixAt(i, scratch.matrix);
      grips.current!.setColorAt(i, paint.set(look.kind === 'bot' ? '#aab0bf' : PEOPLE[look.index]!.skin));
    });
    scratch.rotation.order = 'XYZ';
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
    grips.current!.count = opponents.length;
    grips.current!.instanceMatrix.needsUpdate = true;
    if (grips.current!.instanceColor) grips.current!.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ref} args={[cardGeometry, undefined, MAX_OPPONENTS * MAX_FAN]} frustumCulled={false} castShadow>
        <meshBasicMaterial map={cardTexture('back')} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={grips} args={[gripGeometry, undefined, MAX_OPPONENTS]} frustumCulled={false} castShadow>
        <meshLambertMaterial />
      </instancedMesh>
    </>
  );
}

