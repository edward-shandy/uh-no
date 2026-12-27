import type { Card } from '@uh-no/rules';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { BUBBLE, BUBBLE_CENTER, BUBBLE_ON_CARD, COLOR_SHAPES, FOUR_COLORS, cardSymbol } from '../cardArt.ts';
import woodUrl from './wood.webp';

/** Kartu yang sama dengan CardFace.tsx, digambar di canvas untuk meja 3D. Satuannya juga kotak 100×140. */

const PIXELS = 2;
const FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';

/** Warna diambil dari styles.css supaya kartu 2D dan 3D selalu sama. */
export function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

/** Selebar ini gambar kayunya di meja sebelum berulang. */
const WOOD_SIZE = 6;

/** Kayu meja, berulang mulus ke segala arah. Terisi setelah loadTextures. */
export let wood: Texture;

/** Font harus siap sebelum menggambar; kalau tidak, teksturnya memakai font cadangan selamanya. */
export async function loadTextures(): Promise<void> {
  const font = document.fonts.load(`800 80px ${FONT}`).catch(() => {});
  wood = await new TextureLoader().loadAsync(woodUrl);
  wood.wrapS = wood.wrapT = RepeatWrapping;
  wood.repeat.setScalar(1 / WOOD_SIZE);
  wood.colorSpace = SRGBColorSpace;
  wood.anisotropy = 8;
  await font;
}

const cache = new Map<string, CanvasTexture>();

export function cardTexture(card: Card | 'back'): CanvasTexture {
  const key = card === 'back' ? card : [card.kind, 'color' in card && card.color, card.kind === 'number' && card.value].join();
  let texture = cache.get(key);
  if (!texture) {
    texture = new CanvasTexture(draw(card));
    texture.colorSpace = SRGBColorSpace;
    cache.set(key, texture);
  }
  return texture;
}

let edges: CanvasTexture | undefined;

/** Sisi tumpukan kartu: garis-garis tipis di antara lembarannya. */
export function cardEdges(): CanvasTexture {
  if (!edges) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 64;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fdfcff';
    pen.fillRect(0, 0, 1, 64);
    pen.fillStyle = '#a9a5b5';
    for (let y = 0; y < 64; y += 4) pen.fillRect(0, y, 1, 1);
    edges = new CanvasTexture(canvas);
    edges.colorSpace = SRGBColorSpace;
  }
  return edges;
}

function draw(card: Card | 'back'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 100 * PIXELS;
  canvas.height = 140 * PIXELS;
  const pen = canvas.getContext('2d')!;
  pen.scale(PIXELS, PIXELS);
  pen.lineCap = pen.lineJoin = 'round';

  const color = card !== 'back' && 'color' in card ? card.color : null;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, 100, 140);
  pen.fillStyle = cssColor(color ?? 'wild');
  pen.beginPath();
  pen.roundRect(5, 5, 90, 130, 9);
  pen.fill();

  inside(pen, () => {
    const { x, y, degrees, scale } = BUBBLE_ON_CARD;
    pen.translate(x, y);
    pen.rotate((degrees * Math.PI) / 180);
    pen.scale(scale, scale);
    pen.translate(-50, -46);
    if (card === 'back') drawLogo(pen);
    else drawBubble(pen, card);
  });
  if (card === 'back') return canvas;

  const ink = color === 'yellow' ? cssColor('ink') : '#fff';
  for (const turned of [false, true]) {
    inside(pen, () => {
      if (turned) {
        pen.translate(100, 140);
        pen.rotate(Math.PI);
      }
      drawCorner(pen, card, ink);
    });
  }
  if (color) {
    inside(pen, () => {
      pen.translate(71, 11);
      pen.scale(0.83, 0.83);
      pen.fillStyle = ink;
      pen.fill(new Path2D(COLOR_SHAPES[color]));
    });
  }
  return canvas;
}

function drawLogo(pen: CanvasRenderingContext2D): void {
  pen.fillStyle = '#fff';
  pen.fill(new Path2D(BUBBLE));
  pen.font = `800 28.5px ${FONT}`;
  const [name, mark] = ['Uh No', '!'];
  const start = 50 - pen.measureText(name + mark).width / 2;
  pen.fillStyle = cssColor('ink');
  pen.fillText(name, start, 54);
  pen.fillStyle = cssColor('red');
  pen.fillText(mark, start + pen.measureText(name).width, 54);
}

function drawBubble(pen: CanvasRenderingContext2D, card: Card): void {
  const bubble = new Path2D(BUBBLE);
  const color = 'color' in card ? card.color : null;
  pen.fillStyle = pen.strokeStyle = '#fff';
  pen.fill(bubble);
  if (!color) {
    pen.lineWidth = 9;
    pen.stroke(bubble);
    inside(pen, () => {
      pen.clip(bubble);
      const { x, y } = BUBBLE_CENTER;
      FOUR_COLORS.forEach((quarter, i) => {
        pen.fillStyle = cssColor(quarter);
        pen.fillRect(i % 2 === 0 ? x - 55.75 : x + 1.75, i < 2 ? y - 57.75 : y + 1.75, 54, 56);
      });
    });
  }

  const symbol = cardSymbol(card);
  if (!symbol) return;
  const paint = color ? cssColor(color) : '#fff';
  const edge = cssColor('ink');
  if ('text' in symbol) {
    const [size, baseline] = symbol.text.length > 1 ? [58, 65] : [72, 69];
    pen.font = `800 ${size}px ${FONT}`;
    pen.textAlign = 'center';
    pen.lineWidth = 7;
    pen.strokeStyle = pen.fillStyle = edge;
    pen.strokeText(symbol.text, 53.5, baseline + 4);
    pen.fillText(symbol.text, 53.5, baseline + 4);
    pen.strokeText(symbol.text, 50, baseline);
    pen.fillStyle = paint;
    pen.fillText(symbol.text, 50, baseline);
  } else {
    const lines = new Path2D(symbol.lines);
    pen.strokeStyle = edge;
    pen.lineWidth = 17;
    inside(pen, () => {
      pen.translate(3, 3.5);
      pen.stroke(lines);
    });
    pen.stroke(lines);
    pen.strokeStyle = paint;
    pen.lineWidth = 10;
    pen.stroke(lines);
  }
}

function drawCorner(pen: CanvasRenderingContext2D, card: Card, ink: string): void {
  const symbol = cardSymbol(card);
  if (symbol && 'text' in symbol) {
    pen.fillStyle = ink;
    pen.font = `800 25px ${FONT}`;
    pen.fillText(symbol.text, 11, 30);
  } else if (symbol) {
    pen.translate(5, 7);
    pen.scale(0.29, 0.29);
    pen.strokeStyle = ink;
    pen.lineWidth = 12;
    pen.stroke(new Path2D(symbol.lines));
  } else {
    pen.translate(9, 9);
    pen.scale(0.23, 0.23);
    drawBubble(pen, card);
  }
}

/** Kembalikan posisi dan skala pena setelahnya. */
function inside(pen: CanvasRenderingContext2D, paint: () => void): void {
  pen.save();
  paint();
  pen.restore();
}
