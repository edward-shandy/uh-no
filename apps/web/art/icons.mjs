// The app icons as PNG files, made from public/icon.svg: node icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const folder = new URL('../public/', import.meta.url).pathname;
const rounded = readFileSync(`${folder}icon.svg`, 'utf8');
// Phones cut these two into their own shape.
const square = rounded.replace(/ rx="\d+"/, '');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [name, size, svg] of [
  ['icon-192', 192, rounded],
  ['icon-512', 512, rounded],
  ['icon-maskable-512', 512, square],
  ['apple-touch-icon', 180, square],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg}`);
  await page.screenshot({ path: `${folder}${name}.png`, omitBackground: true });
}
await browser.close();
