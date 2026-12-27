// Pictures of the real cards from CardFace.tsx, for the cards the dolls hold.
// Needs a running `npm run dev`: node cards.mjs <dev url> <out folder>
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [url, out] = process.argv.slice(2);
const CARDS = {
  back: null,
  wild: { kind: 'wild' },
  wild4: { kind: 'wild4' },
  skip: { kind: 'skip', color: 'red' },
  reverse: { kind: 'reverse', color: 'blue' },
  draw2: { kind: 'draw2', color: 'green' },
  seven: { kind: 'number', color: 'yellow', value: 7 },
};

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 500, height: 700 } });
await page.goto(url);
for (const [name, card] of Object.entries(CARDS)) {
  await page.evaluate(async (props) => {
    const [{ CardFace, CardBack }, { default: { createElement } }, { default: { renderToStaticMarkup } }] = await Promise.all([
      import('/src/client/CardFace.tsx'), import('/@id/react'), import('/@id/react-dom/server'),
    ]);
    document.documentElement.style.cssText = '--card-w: 500px; background: none';
    document.body.style.cssText = 'margin: 0; background: none';
    document.body.innerHTML = renderToStaticMarkup(props ? createElement(CardFace, { card: { id: 0, ...props } }) : createElement(CardBack));
    await document.fonts.ready;
  }, card);
  await page.screenshot({ path: `${out}/${name}.png`, omitBackground: true });
}
await browser.close();
