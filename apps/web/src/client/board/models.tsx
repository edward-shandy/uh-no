import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, Object3D, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BODY_PROFILE, LOOK_COLORS, PEOPLE, ROBOT, type Look, type Part } from '../avatar/looks.ts';
import { CARD, tableEdge } from './layout.ts';

/** Bentuk-bentuk yang dipakai bersama, dibuat sekali saja. */

/** Kartu bersudut bulat yang teksturnya pas memenuhi muka kartu. */
export const cardGeometry = (() => {
  const { width: w, height: h } = CARD;
  const r = 0.13;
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

/** Sejauh ini mejanya memanjang ke arahmu, sampai keluar dari bawah layar. */
const TABLE_FRONT = 14;

const TABLE_THICKNESS = 0.3;
const TABLE_BEVEL = 0.05;

export function tableGeometry(rx: number, rz: number): BufferGeometry {
  const back = Array.from({ length: 41 }, (_, i) => {
    const { x, z } = tableEdge((i / 40) * Math.PI, rx, rz);
    return new Vector2(x, -z);
  });
  const outline = [...back, new Vector2(-rx, -TABLE_FRONT), new Vector2(rx, -TABLE_FRONT)];
  return new ExtrudeGeometry(new Shape(outline), { depth: TABLE_THICKNESS, bevelThickness: TABLE_BEVEL, bevelSize: TABLE_BEVEL, bevelSegments: 3 })
    .rotateX(-Math.PI / 2)
    .translate(0, -TABLE_THICKNESS - TABLE_BEVEL, 0);
}

/** Badan boneka; warnanya beda tiap pemain. */
export const bodyGeometry = new LatheGeometry(BODY_PROFILE.map(([x, y]) => new Vector2(x, y)), 20);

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
    shape === 'ball' ? new SphereGeometry(1, 14, 10).scale(...size)
    : shape === 'tube' ? new CylinderGeometry(top, 1, 1, 14).scale(...size)
    : shape === 'ring' ? new TorusGeometry(1, thin, 6, 16, half ? Math.PI : Math.PI * 2).rotateX(-Math.PI / 2).scale(...size)
    : new RoundedBoxGeometry(width, height, depth, 2, round);
  // Kotak bulat tidak punya index, sedangkan semua yang digabung harus seragam.
  return (geometry.index ? geometry.toNonIndexed() : geometry).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at);
}

/** Kepalan yang menggenggam kartu, dilihat dari depan: punggung jarinya. */
export const fistGeometry = mergeGeometries([
  new SphereGeometry(1, 12, 9).scale(0.13, 0.1, 0.09).translate(0, -0.04, -0.02),
  ...[-0.09, -0.03, 0.03, 0.09].map((x, i) =>
    new SphereGeometry(1, 9, 7).scale(0.036, 0.085, 0.05).translate(x, 0.03 + (i % 3 === 0 ? -0.012 : 0), 0.045)),
]);

/** Penunjuk di atas kepala pemain yang sedang giliran. */
export const markerGeometry = new ConeGeometry(0.15, 0.28, 18).rotateX(Math.PI);

/** Panah pipih di meja yang menunjuk ke +z. */
export const arrowGeometry = (() => {
  const shape = new Shape([[-0.17, -0.12], [0, 0.14], [0.17, -0.12], [0, -0.03]].map(([x, y]) => new Vector2(x, y)));
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);
})();

export const scratch = new Object3D();

function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry;
}
