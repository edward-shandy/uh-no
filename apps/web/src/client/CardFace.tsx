import type { Card } from '@uh-no/rules';
import { useId } from 'react';
import { BUBBLE, BUBBLE_CENTER, BUBBLE_ON_CARD, COLOR_SHAPES, FOUR_COLORS, cardSymbol } from './cardArt.ts';

const { x, y, degrees, scale } = BUBBLE_ON_CARD;
const IN_BUBBLE = `translate(${x} ${y}) rotate(${degrees}) scale(${scale}) translate(-50 -46)`;

/** Lebarnya mengikuti --card-w. Isinya tidak dibacakan screen reader, jadi pemakainya yang memberi label. */
export function CardFace({ card }: { card: Card }) {
  const color = 'color' in card ? card.color : null;
  const symbol = cardSymbol(card);
  const corner = symbol === null ? <g transform="translate(9 9) scale(.23)"><FourColorBubble /></g>
    : 'text' in symbol ? <text className="card-corner" x="11" y="30" fontSize="25">{symbol.text}</text>
    : <path className="card-corner line" d={symbol.lines} strokeWidth="12" transform="translate(5 7) scale(.29)" />;
  return (
    <svg className={`card ${color ?? 'wild'}`} viewBox="0 0 100 140" aria-hidden="true">
      <CardPaper />
      <g transform={IN_BUBBLE}>
        {color ? <path d={BUBBLE} fill="#fff" /> : <FourColorBubble />}
        {symbol && <CardSymbol symbol={symbol} />}
      </g>
      {corner}
      <g transform="rotate(180 50 70)">{corner}</g>
      {color && <path className="card-corner" d={COLOR_SHAPES[color]} transform="translate(71 11) scale(.83)" />}
    </svg>
  );
}

export function CardBack() {
  return (
    <svg className="card wild" viewBox="0 0 100 140" aria-hidden="true">
      <CardPaper />
      <g transform={IN_BUBBLE}>
        <path d={BUBBLE} fill="#fff" />
        <text className="card-logo" x="50" y="54" fontSize="28.5">Uh No<tspan>!</tspan></text>
      </g>
    </svg>
  );
}

function CardPaper() {
  return (
    <>
      <rect width="100" height="140" rx="13" fill="#fff" />
      <rect className="card-field" x="5" y="5" width="90" height="130" rx="9" />
    </>
  );
}

function CardSymbol({ symbol }: { symbol: NonNullable<ReturnType<typeof cardSymbol>> }) {
  if ('text' in symbol) {
    const [size, baseline] = symbol.text.length > 1 ? [58, 65] : [72, 69];
    return (
      <>
        <text className="card-symbol shadow" x="53.5" y={baseline + 4} fontSize={size}>{symbol.text}</text>
        <text className="card-symbol" x="50" y={baseline} fontSize={size}>{symbol.text}</text>
      </>
    );
  }
  return (
    <>
      <path className="card-symbol line edge" d={symbol.lines} transform="translate(3 3.5)" />
      <path className="card-symbol line edge" d={symbol.lines} />
      <path className="card-symbol line" d={symbol.lines} />
    </>
  );
}

function FourColorBubble() {
  const id = useId();
  const { x: cx, y: cy } = BUBBLE_CENTER;
  return (
    <>
      <path d={BUBBLE} fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round" />
      <clipPath id={id}><path d={BUBBLE} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {FOUR_COLORS.map((color, i) => (
          <rect key={color} fill={`var(--${color})`} width="54" height="56"
            x={i % 2 === 0 ? cx - 1.75 - 54 : cx + 1.75} y={i < 2 ? cy - 1.75 - 56 : cy + 1.75} />
        ))}
      </g>
    </>
  );
}
