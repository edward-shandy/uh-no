import view from './views.json';

/** Posisi semua benda di meja 3D, dan titiknya di layar saat kamu menoleh. */

export type Point = readonly [x: number, y: number, z: number];

export interface Label {
  x: number;
  y: number;
  maxWidth: number;
  /** Orangnya di luar layar, di balik tepi ini. */
  edge: 'left' | 'right' | null;
}

export interface Seat {
  position: Point;
  /** Rotasi supaya avatar menghadap tengah meja. */
  facing: number;
  /** Seberapa jauh kamu harus menoleh ke kanan untuk menatapnya, dalam radian. */
  yaw: number;
}

export interface Spot {
  x: number;
  y: number;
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
  /** Kamera ada di matamu: `focal` piksel di belakang layar, menatap lurus ke titik `center`. */
  camera: { position: Point; pitch: number; focal: number; center: Spot };
  /** Sejauh ini kamu bisa menoleh, dalam radian. */
  maxYaw: number;
  seats: Seat[];
  piles: { draw: Point; discard: Point };
  /** Lebar satu kartu meja di layar. */
  cardWidth: number;
}

/** Yang ikut bergerak di layar saat kamu menoleh. */
export interface Sight {
  labels: Label[];
  drawPile: Spot;
  discard: Spot;
}

/**
 * Satu satuan = 30 cm. Kartu di meja, di tangan lawan, dan di tanganmu sama besar; di layar bedanya hanya karena jaraknya.
 * Lebarnya 9 cm, seperti kartu UNO besar, supaya angkanya masih terbaca dari jarak 1 meter.
 */
export const CARD = { width: 0.3, height: 0.42 };
export const AVATAR_TOP = 1.95;
/** Ukuran badan lawan: kepalanya kira-kira 40 cm di atas meja, dan muat di jatah duduk 60 cm per orang. */
export const AVATAR_SIZE = 0.85;

/** Pemain duduk sedikit lebih rendah dari meja, jadi yang terlihat mulai dari dadanya. */
const SEAT_DROP = 0.2;
const PILE_GAP = 0.38;
const SEAT_GAP = 0.62;
/** Kartu di tanganmu kira-kira 33 cm dari mata. */
const HAND_DISTANCE = 1.1;
const LABEL_HEIGHT = 28;
/** Cukup untuk nama pendek dan jumlah kartunya. */
const LABEL_WIDTH = 74;
/** Jarak titik tengah label dari tepi layar. */
const LABEL_MARGIN = 34;
/** Di layar lebar, tanganmu dan kabar gilirannya hanya memakai bagian tengah sejauh ini ke tiap sisi. */
const HAND_REACH = 400;
const LABEL_DROP = 9;
/** Kepala tidak bisa menoleh lebih jauh dari ini tanpa memutar badan. */
const MAX_YAW = 75;
const MIN_YAW = 55;

/** Tepi meja: oval yang sisinya sedikit lebih lurus. Sudut 0 = kanan, π/2 = belakang, 3π/2 = depan (tempatmu). */
export function tableEdge(angle: number, rx: number, rz: number): { x: number; z: number } {
  const curve = (value: number) => Math.sign(value) * Math.abs(value) ** 0.86;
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

const PITCH = (view.pitch * Math.PI) / 180;

/** Arah pandang ke sebuah titik, sebagai kemiringan ke kanan dan ke atas dari arah lurus ke depan. */
function see([x, y, z]: Point, yaw = 0) {
  const [up, away] = [y - view.eye.y, view.eye.z - z];
  const right = x * Math.cos(yaw) - away * Math.sin(yaw);
  const ahead = away * Math.cos(yaw) + x * Math.sin(yaw);
  const depth = ahead * Math.cos(PITCH) - up * Math.sin(PITCH);
  return { x: right / depth, y: (ahead * Math.sin(PITCH) + up * Math.cos(PITCH)) / depth, depth };
}

/**
 * Matamu tidak pernah pindah dari kursimu; ukuran layar hanya menentukan seberapa besar pemandangannya digambar.
 * Titik di layar = `center` + `focal` × arah pandang, jadi panorama dari art/room.py selalu pas dengan benda 3D-nya.
 */
export function computeLayout(seatCount: number, frame: Frame): BoardLayout {
  const { width, height, top, screenHeight } = frame;
  const { eye, table: { rx, rz }, piles } = view;

  // Semua orang, termasuk kamu, duduk berjarak sama mengelilingi meja, searah jarum jam dari tempatmu.
  const fractions = Array.from({ length: seatCount }, (_, i) => (i + 1) / (seatCount + 1));
  const seats = alongEdge(1.5 * Math.PI, -0.5 * Math.PI, fractions, rx + SEAT_GAP, rz + SEAT_GAP).map(({ x, z }) => ({
    position: [x, -SEAT_DROP, z] as Point, facing: Math.atan2(-x, -z), yaw: Math.atan2(x, eye.z - z),
  }));

  // Kepala orang di seberang dan kedua tumpukan kartu harus muat di atas tanganmu.
  const highest = see([0, AVATAR_TOP * AVATAR_SIZE - SEAT_DROP + 0.2, -rz - SEAT_GAP]).y;
  const lowest = see([0, 0, piles + CARD.height / 2]).y;
  // HP miring terlalu pendek untuk memperlihatkan dindingnya juga; kartunya lebih penting.
  const headroom = height * (height < 250 ? 0.06 : 0.19);
  const focal = Math.min(width * 1.08, (height - 34 - headroom) / (highest - lowest), screenHeight * 0.9);
  // Kalau lebarnya yang membatasi, sisa tingginya dibagi: sebagian di atas kepala mereka, sebagian di depan tanganmu.
  const spare = height - 34 - headroom - (highest - lowest) * focal;
  const center = { x: width / 2, y: height - 30 + lowest * focal - spare * 0.3 };

  // Menoleh secukupnya: sampai tetanggamu di tengah layar, dan tidak melewati tepi panorama.
  const farthest = Math.max(...seats.map(({ yaw }) => Math.abs(yaw)));
  const down = (screenHeight - top - center.y) / focal;
  const corner = Math.atan2(width / 2 / focal, Math.cos(PITCH) - down * Math.sin(PITCH));
  return {
    frame,
    camera: { position: [0, eye.y, eye.z], pitch: PITCH, focal, center },
    maxYaw: Math.min(Math.max(farthest, (MIN_YAW * Math.PI) / 180), (MAX_YAW * Math.PI) / 180, (view.picture.side * Math.PI) / 180 - corner),
    seats,
    piles: { draw: [-PILE_GAP, 0, piles], discard: [PILE_GAP, 0, piles] },
    cardWidth: (CARD.width / see([0, 0, piles]).depth) * focal,
  };
}

/** Tempat label dan tumpukan kartu di layar saat kamu menoleh sejauh `yaw`. */
export function sightAt({ camera: { focal, center }, frame: { width, height, screenHeight, top }, seats, piles }: BoardLayout, yaw: number): Sight {
  const toScreen = (point: Point) => {
    const { x, y, depth } = see(point, yaw);
    return { x: depth > 0.1 ? center.x + x * focal : NaN, y: center.y - y * focal };
  };

  const widest = Math.min(150, width * 0.3);
  const labels = seats.map((seat): Label => {
    // Label ada di meja, di depan pemainnya. Tetangga yang sangat dekat dilihat dari atas, jadi labelnya di dadanya.
    const [x, , z] = seat.position;
    const near = Math.min(Math.max((3.4 - Math.hypot(x, z - view.eye.z)) / 1.2, 0), 1);
    const mix = (table: number, chest: number) => table + (chest - table) * near;
    const seen = ({ x, y }: Spot) => x > LABEL_MARGIN * 0.6 && x < width - LABEL_MARGIN * 0.6 && y < (Math.abs(x - center.x) > HAND_REACH ? screenHeight - top - 40 : height);
    // Kalau badannya terpotong tepi layar tapi kartunya terlihat, namanya ikut kartunya.
    const spot = [
      toScreen([mix(x * 0.86, x), mix(0.05, 0.3), mix(z * 0.8, z)]),
      toScreen([x + Math.sin(seat.facing) * 0.5, 0.1, z + Math.cos(seat.facing) * 0.5]),
    ].find(seen);
    if (!spot) return seat.yaw > yaw ? { x: width, y: height * 0.72, maxWidth: 0, edge: 'right' } : { x: 0, y: height * 0.72, maxWidth: 0, edge: 'left' };
    return { x: Math.min(Math.max(spot.x, LABEL_MARGIN), width - LABEL_MARGIN), y: spot.y + LABEL_DROP, maxWidth: widest, edge: null };
  });

  // Yang terlihat dan bertabrakan turun satu baris, berselang-seling.
  const seen = labels.filter(({ edge }) => !edge);
  [...seen.filter((_, i) => i % 2 === 0), ...seen.filter((_, i) => i % 2 === 1)].forEach((label, i, order) => {
    const near = order.slice(0, i).filter((other) => Math.abs(other.x - label.x) < LABEL_WIDTH).sort((a, b) => a.y - b.y);
    for (const other of near) if (Math.abs(other.y - label.y) < LABEL_HEIGHT) label.y = other.y + LABEL_HEIGHT;
  });
  for (const label of seen) {
    for (const other of seen) {
      if (other !== label && Math.abs(label.y - other.y) < LABEL_HEIGHT - 1) label.maxWidth = Math.min(label.maxWidth, Math.abs(label.x - other.x) - 3);
    }
    label.maxWidth = Math.min(label.maxWidth, 2 * Math.min(label.x, width - label.x) - 2);
  }

  return { labels, drawPile: toScreen(piles.draw), discard: toScreen(piles.discard) };
}

/** Titik di atas meja yang di layar terlihat tepat di tanganmu, ke mana pun kamu menoleh. */
export function handAt({ camera: { focal, center }, frame: { screenHeight, top } }: BoardLayout, yaw: number): Point {
  const down = (screenHeight * 0.84 - top - center.y) / focal;
  const [up, ahead] = [-Math.sin(PITCH) - down * Math.cos(PITCH), Math.cos(PITCH) - down * Math.sin(PITCH)];
  const reach = HAND_DISTANCE / Math.hypot(up, ahead);
  return [Math.sin(yaw) * ahead * reach, view.eye.y + up * reach, view.eye.z - Math.cos(yaw) * ahead * reach];
}

export const TABLE = view.table;
/** Bagian pandangan yang ada di panorama ruangan, dalam derajat: ke tiap sisi, ke atas, dan ke bawah. */
export const PANORAMA = view.picture;
