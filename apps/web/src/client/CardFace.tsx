import type { Card } from '@uh-no/rules';
import { IngredientIcon, CardSymbol } from './icons.tsx';
import { actionName } from './text.ts';

export function CardFace({ card }: { card: Card }) {
  const color = 'color' in card ? card.color : null;
  return (
    <span className={`card ${color ?? 'wild'}`}>
      {color && <span className="card-corner"><IngredientIcon color={color} /></span>}
      <span className="card-symbol"><CardSymbol card={card} /></span>
      <span className="card-label">{actionName(card)}</span>
    </span>
  );
}
