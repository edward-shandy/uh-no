// Everything printed or lit in room.py, drawn with the game's own shapes and font: node room_signs.mjs <dev url> <out folder>
import { chromium } from '@playwright/test';

const [url, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
await page.goto(url);

const pictures = await page.evaluate(async () => {
  const { BUBBLE, COLOR_SHAPES } = await import('/src/client/cardArt.ts');
  await document.fonts.load('800 80px "Bricolage Grotesque Variable"');
  document.documentElement.style.background = document.body.style.background = 'none';
  document.body.style.margin = 0;
  const [RED, BLUE, GREEN, YELLOW, INK, CREAM] = ['#d9232e', '#0a62c9', '#0b8440', '#ffc600', '#17151f', '#fbf3e4'];
  const colors = { red: RED, yellow: YELLOW, green: GREEN, blue: BLUE };
  const shape = (color, x, y, size, fill) => `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})"><path fill="${fill}" d="${COLOR_SHAPES[color]}"/></g>`;
  const write = (text, x, y, size, fill, more = '') => `<text x="${x}" y="${y}" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="${size}" text-anchor="middle" fill="${fill}" ${more}>${text}</text>`;
  const bubble = (x, y, size, more) => `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})"><path d="${BUBBLE}" ${more}/></g>`;
  const svg = (w, h, inner) => ({ w, h, html: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">${inner}</svg>` });
  const fill = (w, h, color) => `<rect width="${w}" height="${h}" fill="${color}"/>`;
  const all = {};

  // Only the words of the neon sign: its tube is a real one
  all.sign = svg(1000, 1000, write(`Uh No<tspan stroke="#ffb3bf">!</tspan>`, 500, 535, 270, 'none', 'stroke="#fff" stroke-width="15" stroke-linejoin="round"'));
  // Tone on tone, over the colour in play
  all.wallpaper = svg(512, 512, fill(512, 512, '#fff') + Object.keys(colors).map((color, i) => {
    const [x, y] = [64 + (i % 2) * 256, 64 + (i > 1) * 256];
    return shape(color, x, y, 74, '#d3d3d3') + `<circle cx="${x + 128}" cy="${y}" r="9" fill="#dadada"/><circle cx="${x}" cy="${y + 128}" r="9" fill="#dadada"/>`;
  }).join(''));

  // Old travel-poster style: rays, a big shape and a line of text
  const LINES = { red: 'SKIP A TURN', yellow: 'REVERSE IT', green: 'DRAW TWO', blue: 'PLAY A CARD' };
  for (const [color, paint] of Object.entries(colors)) {
    const light = color === 'yellow' ? INK : '#fff';
    const rays = Array.from({ length: 18 }, (_, i) => `<path d="M400 440 L${400 + 1200 * Math.cos((i / 9) * Math.PI)} ${440 + 1200 * Math.sin((i / 9) * Math.PI)} L${400 + 1200 * Math.cos(((i + 0.5) / 9) * Math.PI)} ${440 + 1200 * Math.sin(((i + 0.5) / 9) * Math.PI)}Z" fill="#000" opacity=".1"/>`).join('');
    all[color] = svg(800, 1060, fill(800, 1060, paint) + rays + `<circle cx="400" cy="440" r="265" fill="${CREAM}"/><circle cx="400" cy="440" r="240" fill="none" stroke="${paint}" stroke-width="8"/>`
      + shape(color, 400, 440, 330, color === 'yellow' ? '#e5a800' : paint) + write(LINES[color], 400, 872, 98, light) + `<rect x="80" y="910" width="640" height="7" fill="${light}"/>` + write('THE UH NO! CLUB', 400, 975, 44, light, 'letter-spacing="8"')
      + `<rect x="28" y="28" width="744" height="1004" fill="none" stroke="${light}" stroke-width="7"/>`);
  }

  // A dartboard, with its numbers
  const wedge = (i, from, to, color) => {
    const [a, b] = [(i - 0.5) * 18, (i + 0.5) * 18].map((turn) => ((turn - 90) * Math.PI) / 180);
    const point = (r, turn) => `${500 + r * Math.cos(turn)} ${500 + r * Math.sin(turn)}`;
    return `<path d="M${point(from, a)} L${point(to, a)} A${to} ${to} 0 0 1 ${point(to, b)} L${point(from, b)} A${from} ${from} 0 0 0 ${point(from, a)}Z" fill="${color}" stroke="#b9b9b9" stroke-width="3"/>`;
  };
  all.darts = svg(1000, 1000, `<circle cx="500" cy="500" r="495" fill="${INK}"/>` + [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].map((number, i) => {
    const [plain, bright] = i % 2 ? [CREAM, GREEN] : [INK, RED];
    const turn = ((i * 18 - 90) * Math.PI) / 180;
    return wedge(i, 30, 385, plain) + wedge(i, 225, 250, bright) + wedge(i, 360, 385, bright) + write(number, 500 + 440 * Math.cos(turn), 522 + 440 * Math.sin(turn), 62, '#fff');
  }).join('') + `<circle cx="500" cy="500" r="36" fill="${GREEN}" stroke="#b9b9b9" stroke-width="3"/><circle cx="500" cy="500" r="16" fill="${RED}"/>`);

  all.marquee = svg(1200, 360, `<defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="#ffd94a"/><stop offset="1" stop-color="#ff9a1f"/></linearGradient></defs>` + fill(1200, 360, 'url(#m)')
    + Array.from({ length: 24 }, (_, i) => `<path d="M600 420 L${i * 100 - 600} -60 L${i * 100 - 550} -60Z" fill="#fff" opacity=".25"/>`).join('')
    + write('CARD PANIC', 606, 248, 190, INK, 'opacity=".5"') + write('CARD PANIC', 600, 240, 190, RED, `stroke="#fff" stroke-width="16" paint-order="stroke" stroke-linejoin="round"`));
  // The start screen of a game that does not exist
  const card = (x, y, turn, color, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><rect x="-62" y="-88" width="124" height="176" rx="14" fill="#fff"/><rect x="-52" y="-78" width="104" height="156" rx="9" fill="${colors[color]}"/>${shape(color, 0, 0, 74, '#fff')}</g>`;
  all.screen = svg(1000, 760, `<defs><radialGradient id="s"><stop stop-color="#2a4d9c"/><stop offset="1" stop-color="#070d2c"/></radialGradient></defs>` + fill(1000, 760, 'url(#s)')
    + Array.from({ length: 70 }, (_, i) => `<rect x="${(i * 379) % 1000}" y="${(i * 211) % 520}" width="5" height="5" fill="#fff" opacity="${0.3 + (i % 5) / 8}"/>`).join('')
    + card(270, 330, -20, 'red') + card(420, 300, -7, 'yellow') + card(575, 300, 7, 'green') + card(728, 330, 20, 'blue')
    + write('CARD PANIC', 500, 150, 112, '#ffe14d') + write('INSERT COIN', 500, 585, 70, '#7ff0ff') + write('1UP 004200', 210, 690, 44, '#fff') + write('HI 098760', 800, 690, 44, '#ff7a8a')
    + Array.from({ length: 190 }, (_, i) => `<rect y="${i * 4}" width="1000" height="1.6" fill="#000" opacity=".22"/>`).join(''));
  all.side = svg(700, 1500, fill(700, 1500, '#c81f2b') + `<path d="M0 900 L700 480 L700 760 L0 1180Z" fill="${YELLOW}"/><path d="M0 1010 L700 590 L700 700 L0 1120Z" fill="#fff"/><path d="M0 1230 L700 810 L700 900 L0 1320Z" fill="${BLUE}"/>`
    + `<g transform="translate(350 770) rotate(-31)">${write('CARD', 0, -30, 200, INK, `stroke="#fff" stroke-width="18" paint-order="stroke" stroke-linejoin="round"`)}${write('PANIC', 0, 140, 200, INK, `stroke="#fff" stroke-width="18" paint-order="stroke" stroke-linejoin="round"`)}</g>` + card(330, 330, -12, 'green', 1.2) + card(420, 1290, 10, 'blue', 1.1));
  all.panel = svg(1000, 320, fill(1000, 320, '#1c2144') + `<path d="M0 230 L1000 130 L1000 190 L0 290Z" fill="${RED}"/><path d="M0 255 L1000 155 L1000 170 L0 270Z" fill="${YELLOW}"/>`
    + write('MOVE', 190, 42, 32, '#fff') + [['PLAY', 500], ['DRAW', 670], ['PASS', 840]].map(([word, x]) => write(word, x, 42, 32, '#fff')).join(''));

  // Boxes of games, all made up
  const GAMES = [['MOON MAZE', '#2f3f8f', '#ffe08a'], ['ROCKET ANTS', RED, '#fff'], ['WORD WHALE', '#1586a8', '#fff'], ['OWL POST', '#6a4a35', '#ffd98a'], ['NINE ISLES', '#19936f', '#fff6d8'], ['DICE DASH', YELLOW, INK],
    ['GOLD RAILS', '#22252f', '#f1c04a'], ['MOLE MAIL', '#e9dcc0', '#7a2f22'], ['SKY PARCEL', '#8a5bc4', '#fff'], ['TURTLE TROT', '#4c8f2f', '#fff'], ['CAPTAIN CAT', '#e8712a', '#fff'], ['HUSH!', '#f4b6c6', '#7b1f3c']];
  GAMES.forEach(([name, back, ink], i) => {
    const color = Object.keys(colors)[i % 4];
    all[`spine${i}`] = svg(220, 900, fill(220, 900, back) + `<rect x="0" y="0" width="220" height="26" fill="${ink}" opacity=".85"/><rect y="874" width="220" height="26" fill="${ink}" opacity=".85"/><circle cx="110" cy="128" r="70" fill="${ink}"/>${shape(color, 110, 128, 84, back)}`
      + `<g transform="translate(110 510) rotate(90)">${write(name, 0, 34, name.length > 9 ? 88 : 104, ink)}</g><rect x="60" y="806" width="100" height="42" rx="8" fill="${ink}"/>${write('2-6', 110, 839, 32, back)}`);
    if (i < 4) all[`flat${i}`] = svg(1000, 160, fill(1000, 160, back) + `<rect width="26" height="160" fill="${ink}"/><rect x="974" width="26" height="160" fill="${ink}"/>${write(name, 460, 112, 96, ink)}${shape(color, 890, 80, 90, ink)}`);
  });
  return Object.entries(all).map(([name, { w, h, html }]) => ({ name, w, h, html }));
});
for (const { name, w, h, html } of pictures) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate((inner) => { document.body.innerHTML = inner; }, html);
  await page.screenshot({ path: `${out}/${name}.png`, omitBackground: true });
}
await browser.close();
