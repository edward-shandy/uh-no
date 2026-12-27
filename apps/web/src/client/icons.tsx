import type { Card, Color } from '@uh-no/rules';

/** Garis ikon dalam kotak 24×24. Dipakai SVG di sini dan tekstur kartu 3D. */
export const INGREDIENT_PATHS: Record<Color, string[]> = {
  // Daun
  green: ['M5 19C4 9 10 4 20 4c0 10-5 16-15 15Z', 'M5 19 14 10'],
  // Paha ayam
  red: [
    'M9.5 14.5C6.5 11 9 4 14.5 4 19 4 21 8 19.5 11.5 18 15 13 17 9.5 14.5Z',
    'm9.5 14.5-4 4',
    'M5.5 18.5a1.7 1.7 0 1 0-1.8 1.3 1.7 1.7 0 1 0 1.8-1.3Z',
  ],
  // Ikan
  blue: ['M3 12c3-5 9-7 14-1l4-3v8l-4-3c-5 6-11 4-14-1Z', 'M7.5 11.2v.1'],
  // Cabai
  yellow: ['M15 7c3 0 4 2 3.5 4.5C17.5 17 11 20 4 19c5-1 7-4 8-8 .5-2.5 1.5-4 3-4Z', 'M15 7c0-2 1-3 3-3'],
};

/** Lambang di tengah kartu: teks atau ikon. */
export function cardSymbol(card: Card): { text: string } | { paths: string[] } {
  switch (card.kind) {
    case 'number':
      return { text: String(card.value) };
    case 'draw2':
      return { text: '+2' };
    case 'wild4':
      return { text: '+4' };
    case 'skip':
      return { paths: ['M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0C7 11 8.5 10 9 8c1.5.5 2.5 1.5 3 3 .8-2.5.6-5 0-8Z', 'M4 4 20 20'] };
    case 'reverse':
      return { paths: ['M4 9h13l-4-4', 'M20 15H7l4 4'] };
    case 'wild':
      return { paths: ['M7 13.5A4 4 0 1 1 8 6a4.5 4.5 0 0 1 8 0 4 4 0 1 1 1 7.5V20H7Z', 'M7 16.5h10'] };
  }
}

function Icon({ paths }: { paths: string[] }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

const UI_PATHS = {
  menu: ['M4 7h16M4 12h16M4 17h16'],
  smile: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.1M15 9.5v.1'],
  mic: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4'],
  micOff: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4', 'M4 4l16 16'],
};

export function UiIcon({ name }: { name: keyof typeof UI_PATHS }) {
  return <Icon paths={UI_PATHS[name]} />;
}

export function IngredientIcon({ color }: { color: Color }) {
  return <Icon paths={INGREDIENT_PATHS[color]} />;
}

export function CardSymbol({ card }: { card: Card }) {
  const symbol = cardSymbol(card);
  return 'text' in symbol ? <span className="card-number">{symbol.text}</span> : <Icon paths={symbol.paths} />;
}
