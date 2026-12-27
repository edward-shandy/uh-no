import { BUBBLE } from '../cardArt.ts';
import { CardFace } from '../CardFace.tsx';
import { RULES } from '../text.ts';

/** Aturan main dengan contoh kartunya, untuk halaman "Cara main" dan menu di dalam game. */
export function Rules() {
  return (
    <ol className="rules">
      {RULES.map(({ title, text, cards, shout }) => (
        <li key={title}>
          <span className="rule-cards">
            {cards.map((card) => <CardFace key={card.id} card={card} />)}
            {shout && <ShoutBubble />}
          </span>
          <span><strong>{title}</strong> {text}</span>
        </li>
      ))}
    </ol>
  );
}

function ShoutBubble() {
  return (
    <svg className="rule-shout" viewBox="-4 -1 108 104" aria-hidden="true">
      <path d={BUBBLE} />
      <text x="50" y="54" fontSize="27">Uh No!</text>
    </svg>
  );
}
