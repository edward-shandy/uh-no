import { PerspectiveCamera, Vector3 } from 'three';

/** Posisi semua benda di meja 3D dan titiknya di layar. Kameranya diam, jadi cukup dihitung sekali per ukuran layar. */

export type Point = readonly [x: number, y: number, z: number];

export interface Label {
  x: number;
  y: number;
  maxWidth: number;
}

export interface Seat {
  position: Point;
  /** Rotasi supaya avatar menghadap tengah meja. */
  facing: number;
  label: Label;
}

/** Letak bagian meja yang berisi pemain, di dalam kanvas yang memenuhi layar. */
export interface Frame {
  width: number;
  height: number;
  left: number;
  top: number;
  screenWidth: number;
  screenHeight: number;
}

export interface BoardLayout {
  frame: Frame;
  table: { rx: number; rz: number };
  camera: { position: Point; target: Point };
  seats: Seat[];
  drawPile: { x: number; y: number };
  discard: { x: number; y: number };
  /** Titik di atas meja yang di layar terlihat tepat di tanganmu. */
  hand: Point;
  /** Lebar satu kartu meja di layar. */
  cardWidth: number;
}

export const FOV = 30;
export const CARD = { width: 1.2, height: 1.68 };
export const DRAW_PILE: Point = [-0.85, 0, 0.1];
export const DISCARD: Point = [0.85, 0, 0.1];
export const AVATAR_TOP = 1.95;

const TABLE_SIZE = 2.5;
const SEAT_GAP = 0.6;
const HAND_HEIGHT = 1;
const LABEL_HEIGHT = 28;
const VIEW_DIRECTION = new Vector3(0, 1.05, 1).normalize();

/** Tepi meja: persegi bersudut bulat. Sudut 0 = kanan, π/2 = belakang, 3π/2 = depan (tempatmu). */
export function tableEdge(angle: number, rx: number, rz: number): { x: number; z: number } {
  const curve = (value: number) => Math.sign(value) * Math.sqrt(Math.abs(value));
  return { x: rx * curve(Math.cos(angle)), z: -rz * curve(Math.sin(angle)) };
}

/** Titik-titik berjarak sama di sepanjang tepi, dari satu sudut ke sudut lain. */
export function alongEdge(from: number, to: number, fractions: number[], rx: number, rz: number) {
  const steps = 400;
  const points = Array.from({ length: steps + 1 }, (_, i) => tableEdge(from + ((to - from) * i) / steps, rx, rz));
  const distance = [0];
  for (let i = 1; i <= steps; i++) {
    distance.push(distance[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
  }
  return fractions.map((fraction) => {
    const index = Math.max(1, distance.findIndex((value) => value >= fraction * distance[steps]!));
    const [before, after] = [points[index - 1]!, points[index]!];
    const [dx, dz] = [after.x - before.x, after.z - before.z];
    const rest = (fraction * distance[steps]! - distance[index - 1]!) / (distance[index]! - distance[index - 1]!);
    return { x: before.x + dx * rest, z: before.z + dz * rest, heading: Math.atan2(dx, dz) };
  });
}

/** Lawan mengisi sisi kiri, belakang, dan kanan, searah jarum jam dari tempatmu. */
function seatFractions(count: number): number[] {
  if (count === 1) return [0.5];
  const inset = count === 2 ? 0.3 : count === 3 ? 0.17 : count <= 5 ? 0.08 : 0;
  return Array.from({ length: count }, (_, i) => inset + ((1 - 2 * inset) * i) / (count - 1));
}

export function computeLayout(seatCount: number, frame: Frame): BoardLayout {
  const { width, height } = frame;
  const aspect = width / height;
  // Layar lebar mendapat meja lebar, layar tinggi mendapat meja panjang.
  const rx = TABLE_SIZE * Math.min(Math.max(aspect * 0.85, 1), 2.1);
  const rz = TABLE_SIZE * Math.min(Math.max(1.12 / aspect, 1), 1.5);

  const FRONT_LEFT = Math.PI * 1.13;
  const FRONT_RIGHT = -Math.PI * 0.13;
  const places = alongEdge(FRONT_LEFT, FRONT_RIGHT, seatFractions(seatCount), rx + SEAT_GAP, rz + SEAT_GAP).map(
    ({ x, z }) => ({ position: [x, 0, z] as Point, facing: Math.atan2(-x, -z) }),
  );

  const front = rz * 0.88;
  const corners: Point[] = [[-rx, 0, front], [rx, 0, front], [0, 0, front], [-rx, 0, -rz], [rx, 0, -rz]];
  const camera = fitCamera([...corners, ...places.flatMap(({ position: [x, , z] }) => [[x - 0.6, AVATAR_TOP + 0.15, z], [x + 0.6, AVATAR_TOP + 0.15, z]] as Point[])], aspect);
  const toScreen = ([x, y, z]: Point) => {
    const point = new Vector3(x, y, z).project(camera.camera);
    return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
  };

  const labels = placeLabels(places.map(({ position: [x, , z] }) => toScreen([x, 0.05, z])), width, height);

  const eye = camera.camera.position;
  const toHand = new Vector3(0, 1 - (2 * (frame.screenHeight * 0.84 - frame.top)) / height, 0.5).unproject(camera.camera).sub(eye);
  const hand = eye.clone().addScaledVector(toHand, (HAND_HEIGHT - eye.y) / toHand.y);

  const left = toScreen([DISCARD[0] - CARD.width / 2, 0, DISCARD[2]]);
  const right = toScreen([DISCARD[0] + CARD.width / 2, 0, DISCARD[2]]);
  return {
    frame,
    table: { rx, rz },
    camera: { position: camera.camera.position.toArray(), target: camera.target.toArray() },
    seats: places.map((place, i) => ({ ...place, label: labels[i]! })),
    drawPile: toScreen(DRAW_PILE),
    discard: toScreen(DISCARD),
    hand: hand.toArray(),
    cardWidth: right.x - left.x,
  };
}

/** Kamera sedekat mungkin dengan semua titik tetap terlihat dan berada di tengah. */
function fitCamera(points: Point[], aspect: number) {
  const camera = new PerspectiveCamera(FOV, aspect, 0.1, 100);
  const target = new Vector3();
  const vectors = points.map(([x, y, z]) => new Vector3(x, y, z));
  let distance = 40;
  for (let i = 0; i < 12; i++) {
    camera.position.copy(target).addScaledVector(VIEW_DIRECTION, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const projected = vectors.map((vector) => vector.clone().project(camera));
    const ys = projected.map((point) => point.y);
    const [low, high] = [Math.min(...ys), Math.max(...ys)];
    const halfHeight = Math.tan((FOV * Math.PI) / 360) * distance;
    const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    target.addScaledVector(up, ((low + high) / 2) * halfHeight);
    const extent = Math.max((high - low) / 2, ...projected.map((point) => Math.abs(point.x)));
    distance *= extent / 0.97;
  }
  camera.position.copy(target).addScaledVector(VIEW_DIRECTION, distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return { camera, target };
}

/** Geser label yang nyaris bertumpuk, lalu beri tiap label lebar terbesar yang tidak menimpa tetangganya. */
function placeLabels(anchors: { x: number; y: number }[], width: number, height: number): Label[] {
  const widest = Math.min(140, width * 0.26);
  const margin = Math.min(widest, 76) / 2 + 2;
  const labels = anchors.map(({ x, y }) => ({
    x: Math.min(Math.max(x, margin), width - margin),
    y,
    maxWidth: widest,
  }));

  // Dari belakang ke depan: yang lebih dekat ke layar turun sedikit kalau sebagian tertutup.
  const backToFront = labels.toSorted((a, b) => a.y - b.y);
  backToFront.forEach((label, i) => {
    for (const behind of backToFront.slice(0, i)) {
      const gap = label.y - behind.y;
      const sameRow = gap < LABEL_HEIGHT / 3;
      if (!sameRow && gap < LABEL_HEIGHT && Math.abs(label.x - behind.x) < widest) label.y = behind.y + LABEL_HEIGHT;
    }
    label.y = Math.min(label.y, height - LABEL_HEIGHT / 2);
  });

  for (const label of labels) {
    for (const other of labels) {
      if (other !== label && Math.abs(label.y - other.y) < LABEL_HEIGHT - 1) {
        label.maxWidth = Math.min(label.maxWidth, Math.abs(label.x - other.x) - 3);
      }
    }
    label.maxWidth = Math.min(label.maxWidth, 2 * Math.min(label.x, width - label.x));
  }
  return labels;
}
