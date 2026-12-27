import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, Object3D, Shape, ShapeGeometry, SphereGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

export function tableGeometry(rx: number, rz: number, thickness: number): BufferGeometry {
  const outline = Array.from({ length: 72 }, (_, i) => {
    const { x, z } = tableEdge((i / 72) * Math.PI * 2, rx, rz);
    return new Vector2(x, -z);
  });
  return new ExtrudeGeometry(new Shape(outline), { depth: thickness, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, -thickness, 0);
}

/** Badan boneka kayu; warnanya beda tiap pemain. */
export const bodyGeometry = new LatheGeometry(
  [[0.46, -0.6], [0.44, 0], [0.34, 0.5], [0.2, 0.74], [0, 0.78]].map(([x, y]) => new Vector2(x, y)),
  20,
);

/** Kepala, mata, dan topi koki jadi satu bentuk berwarna, supaya cukup sekali gambar. */
export const headGeometry = mergeGeometries([
  tinted(new SphereGeometry(0.31, 14, 10).translate(0, 0.98, 0), '#f0c998'),
  tinted(new SphereGeometry(0.045, 6, 5).translate(-0.11, 1.0, 0.285), '#14302a'),
  tinted(new SphereGeometry(0.045, 6, 5).translate(0.11, 1.0, 0.285), '#14302a'),
  tinted(new CylinderGeometry(0.27, 0.25, 0.26, 14).translate(0, 1.33, 0), '#ffffff'),
  tinted(new SphereGeometry(0.21, 9, 7).translate(-0.15, 1.52, 0), '#ffffff'),
  tinted(new SphereGeometry(0.21, 9, 7).translate(0.15, 1.52, 0), '#ffffff'),
  tinted(new SphereGeometry(0.21, 9, 7).translate(0, 1.56, 0.08), '#ffffff'),
]);

/** Penunjuk di atas kepala pemain yang sedang giliran. */
export const markerGeometry = new ConeGeometry(0.16, 0.24, 4).rotateX(Math.PI);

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
