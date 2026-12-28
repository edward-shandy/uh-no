import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  LatheGeometry, Object3D, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BODY_PROFILE, LOOK_COLORS, PEOPLE, ROBOT, type Look, type Part } from '../avatar/looks.ts';
import { CARD, tableEdge } from './layout.ts';

/** Bentuk-bentuk yang dipakai bersama, dibuat sekali saja. */

/** Kartu bersudut bulat yang teksturnya pas memenuhi muka kartu. */
export const cardGeometry = (() => {
  const { width: w, height: h } = CARD;
  const r = CARD.width * 0.11;
  const shape = new Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geometry = new ShapeGeometry(shape, 3);
  const position = geometry.getAttribute('position');
  const uv = Array.from({ length: position.count }, (_, i) => [position.getX(i) / w + 0.5, position.getY(i) / h + 0.5]);
  geometry.setAttribute('uv', new Float32BufferAttribute(uv.flat(), 2));
  return geometry;
})();

/** Tumpukan kartu setinggi 1; tingginya diatur lewat scale. */
export const stackGeometry = new BoxGeometry(CARD.width, 1, CARD.height).translate(0, 0.5, 0);

/**
 * Penampang meja dari kain ke luar: [jarak keluar dari tepi, tinggi]. Mejanya sendiri ada di gambar ruangan (art/table.py,
 * dengan ukuran yang sama); bentuk ini hanya menutupi badan pemain di baliknya dan menampung bayangan.
 */
const RIM: [number, number][] = [
  [-0.8, 0], [-0.79, 0.025], [-0.43, 0.025], [-0.42, 0.09], [-0.36, 0.145], [-0.25, 0.17], [-0.13, 0.155], [-0.04, 0.1], [0, 0], [-0.03, -0.12], [-0.12, -0.5],
];
const TURNS = 72;

export function tableGeometry(rx: number, rz: number): BufferGeometry {
  return sweep([
    { y: 0, ring: () => ({ x: 0, z: 0 }) },
    ...RIM.map(([out, y]) => ({ y, ring: (angle: number) => tableEdge(angle, rx + out, rz + out) })),
  ]);
}

/** Kulit di antara cincin-cincin mendatar, dari dalam ke luar. */
function sweep(rings: { y: number; ring: (angle: number) => { x: number; z: number } }[]): BufferGeometry {
  const points: number[] = [];
  const faces: number[] = [];
  rings.forEach(({ y, ring }, row) => {
    for (let i = 0; i <= TURNS; i++) {
      const point = ring((i / TURNS) * Math.PI * 2);
      points.push(point.x, y, point.z);
      if (row === 0 || i === TURNS) continue;
      const [a, b] = [(row - 1) * (TURNS + 1) + i, row * (TURNS + 1) + i];
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** Lantai dan dudukan kursi, dalam ukuran boneka (art/room.py: lantainya 2,5 di bawah kain meja). */
const FLOOR = -2.7;
const SEAT = -0.95;

/** Kursi kulit: rangka kayu, bantalan tebal dengan lipatan, dan deretan paku kuningan di tepinya. */
export const chairGeometry = mergeGeometries([
  tinted(boxAt([1.24, 1.96, 0.16], 0.08, [0, -0.18, -0.66]), '#3a1c10'),
  ...[-1, 0, 1].map((i) => tinted(boxAt([0.37, 1.76, 0.22], 0.1, [i * 0.35, -0.18, -0.55]), i ? '#6d2f1e' : '#7a3623')),
  ...Array.from({ length: 11 }, (_, i) => tinted(new SphereGeometry(0.022, 5, 4).toNonIndexed().translate((i - 5) * 0.11, 0.745, -0.585), '#e0b65c')),
  tinted(boxAt([1.24, 0.2, 1.24], 0.06, [0, SEAT - 0.27, -0.08]), '#3a1c10'),
  tinted(boxAt([1.18, 0.24, 1.2], 0.11, [0, SEAT - 0.1, -0.06]), '#6d2f1e'),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) =>
    tinted(new CylinderGeometry(0.065, 0.04, SEAT - 0.3 - FLOOR, 10).toNonIndexed().translate(x * 0.52, (SEAT - 0.3 + FLOOR) / 2, z * 0.52 - 0.08), '#3a1c10'))),
]);

/** Badan boneka dengan kedua lengannya: satu memegang kartu, satu bersandar di tepi meja. Warnanya beda tiap pemain. */
export const bodyGeometry = mergeGeometries([
  new LatheGeometry(BODY_PROFILE.map(([x, y]) => new Vector2(x, y)), 28).toNonIndexed(),
  arm([[-0.36, 0.42, 0], [-0.56, 0.06, 0.2], [-0.4, 0.12, 0.5], [-0.1, 0.33, 0.69]]),
  arm([[0.36, 0.42, 0], [0.6, 0.12, 0.24], [0.56, 0.32, 0.56], [0.45, 0.47, 0.8]]),
]);

function arm(points: [number, number, number][]): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return mergeGeometries([
    new TubeGeometry(curve, 12, 0.115, 10).toNonIndexed(),
    new SphereGeometry(0.115, 10, 7).toNonIndexed().translate(...points[0]!),
    new SphereGeometry(0.115, 10, 7).toNonIndexed().translate(...points.at(-1)!),
  ]);
}

function boxAt([width, height, depth]: [number, number, number], round: number, at: [number, number, number]): BufferGeometry {
  return new RoundedBoxGeometry(width, height, depth, 2, round).toNonIndexed().translate(...at);
}

const heads = new Map<string, BufferGeometry>();

/** Kepala dan semua yang menempel di sana jadi satu bentuk berwarna, supaya cukup sekali gambar. */
export function headGeometry({ kind, index }: Look): BufferGeometry {
  const key = `${kind}-${index}`;
  let geometry = heads.get(key);
  if (!geometry) {
    const parts = kind === 'bot' ? [...ROBOT, ...eyes('#6ff2e4', 0.36)] : [
      { shape: 'ball', color: PEOPLE[index]!.skin, at: [0, 1.05, 0], size: [0.4, 0.4, 0.4] } satisfies Part,
      ...PEOPLE[index]!.parts,
      ...eyes('#17151f', 0.365),
    ];
    geometry = mergeGeometries(parts.map((part) => tinted(partGeometry(part), part.color === 'body' ? LOOK_COLORS[index]! : part.color)));
    heads.set(key, geometry);
  }
  return geometry;
}

function eyes(color: string, z: number): Part[] {
  return [-0.14, 0.14].map((x) => ({ shape: 'ball', color, at: [x, 1.06, z], size: [0.055, 0.075, 0.04] }));
}

function partGeometry({ shape, at, size, turn = [0, 0, 0], top = 1, thin = 0.3, half = false, round = 0.1 }: Part): BufferGeometry {
  const [width, height, depth] = size;
  const geometry =
    shape === 'ball' ? new SphereGeometry(1, 20, 13).scale(...size)
    : shape === 'tube' ? new CylinderGeometry(top, 1, 1, 28).scale(...size)
    : shape === 'ring' ? new TorusGeometry(1, thin, 10, 28, half ? Math.PI : Math.PI * 2).rotateX(-Math.PI / 2).scale(...size)
    : new RoundedBoxGeometry(width, height, depth, 3, round);
  // Kotak bulat tidak punya index, sedangkan semua yang digabung harus seragam.
  return (geometry.index ? geometry.toNonIndexed() : geometry).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at);
}

/**
 * Kedua tangan lawan. Yang memegang kartu: telapaknya di bawah dan di belakang kipas, hanya jarinya yang naik ke depan.
 * Yang satunya bersandar di tepi meja. Titik nolnya di tepi bawah kartu terdepan.
 */
export const gripGeometry = mergeGeometries([
  new SphereGeometry(1, 14, 9).scale(0.125, 0.065, 0.1).translate(0, -0.09, -0.035),
  ...[-0.087, -0.03, 0.028, 0.083].map((x, i) =>
    new CapsuleGeometry(0.027, i % 3 ? 0.1 : 0.075, 2, 8).rotateX(-0.12).translate(x, -0.03, 0.035)),
  new SphereGeometry(1, 14, 9).scale(0.105, 0.055, 0.11).rotateX(0.25).translate(0.38, 0.03, 0.11),
  ...[-0.07, -0.023, 0.024, 0.07].map((x, i) =>
    new CapsuleGeometry(0.025, i % 3 ? 0.11 : 0.085, 2, 8).rotateX(Math.PI / 2 + 0.55).translate(0.38 + x, -0.005, 0.235)),
  new CapsuleGeometry(0.026, 0.08, 2, 8).rotateX(Math.PI / 2 + 0.4).rotateY(-0.7).translate(0.27, 0.01, 0.16),
]);

/** Penunjuk di atas kepala pemain yang sedang giliran. */
export const markerGeometry = new ConeGeometry(0.13, 0.24, 18).rotateX(Math.PI);

/** Panah pipih di meja yang menunjuk ke +z. */
export const arrowGeometry = (() => {
  const shape = new Shape([[-0.12, -0.08], [0, 0.1], [0.12, -0.08], [0, -0.02]].map(([x, y]) => new Vector2(x, y)));
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);
})();

export const scratch = new Object3D();

function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry;
}

/** Lantai di sekeliling meja. Hanya untuk menampung bayangan: lantainya sendiri ada di gambar ruangan. */
export const floorGeometry = new CircleGeometry(9, 32).rotateX(-Math.PI / 2).translate(0, -2.44, 0);
