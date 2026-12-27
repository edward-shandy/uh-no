import type { Card } from '@uh-no/rules';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { INGREDIENT_PATHS, cardSymbol } from '../icons.tsx';
import { actionName } from '../text.ts';
import { CARD } from './layout.ts';

const WIDTH = 160;
const HEIGHT = Math.round((WIDTH * CARD.height) / CARD.width);
const FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif';

/** Warna diambil dari styles.css supaya kartu 2D dan 3D selalu sama. */
export function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

/** Font harus siap sebelum menggambar; kalau tidak, teksturnya memakai font cadangan selamanya. */
export async function loadCardFont(): Promise<void> {
  await document.fonts.load(`800 80px ${FONT}`).catch(() => {});
}

const cache = new Map<string, CanvasTexture>();

export function cardTexture(card: Card | 'back'): CanvasTexture {
  const key = card === 'back' ? card : [card.kind, 'color' in card && card.color, card.kind === 'number' && card.value].join();
  let texture = cache.get(key);
  if (!texture) {
    texture = new CanvasTexture(card === 'back' ? drawBack() : drawFace(card));
    texture.colorSpace = SRGBColorSpace;
    cache.set(key, texture);
  }
  return texture;
}

function blankCard(background: string): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.fillStyle = background;
  pen.beginPath();
  pen.roundRect(6, 6, WIDTH - 12, HEIGHT - 12, 16);
  pen.fill();
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineCap = pen.lineJoin = 'round';
  return { canvas, pen };
}

function drawBack(): HTMLCanvasElement {
  const { canvas, pen } = blankCard(cssColor('wild'));
  pen.fillStyle = '#fff';
  pen.font = `800 96px ${FONT}`;
  pen.fillText('!', WIDTH / 2, HEIGHT / 2 + 6);
  return canvas;
}

function drawFace(card: Card): HTMLCanvasElement {
  const color = 'color' in card ? card.color : null;
  const { canvas, pen } = blankCard(cssColor(color ?? 'wild'));
  const ink = color === 'yellow' ? cssColor('ink') : '#fff';
  if (color) {
    drawPaths(pen, INGREDIENT_PATHS[color], 14, 14, 42, ink);
  } else {
    pen.fillStyle = cssColor('red');
    pen.fillRect(22, 6, WIDTH - 44, 14);
    pen.fillStyle = cssColor('yellow');
    pen.fillRect(22, HEIGHT - 20, WIDTH - 44, 14);
  }

  const label = actionName(card);
  const middle = HEIGHT / 2 - (label ? 14 : -4);
  const symbol = cardSymbol(card);
  if ('text' in symbol) {
    pen.fillStyle = ink;
    pen.font = `800 ${label ? 84 : 108}px ${FONT}`;
    pen.fillText(symbol.text, WIDTH / 2, middle);
  } else {
    drawPaths(pen, symbol.paths, WIDTH / 2 - 42, middle - 42, 84, ink);
  }
  if (label) {
    pen.fillStyle = ink;
    pen.font = `700 25px ${FONT}`;
    label.split(' ').forEach((word, i) => pen.fillText(word, WIDTH / 2, HEIGHT - 62 + i * 25));
  }
  return canvas;
}

function drawPaths(pen: CanvasRenderingContext2D, paths: string[], x: number, y: number, size: number, ink: string): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 24, size / 24);
  pen.strokeStyle = ink;
  pen.lineWidth = 2;
  for (const path of paths) pen.stroke(new Path2D(path));
  pen.restore();
}
