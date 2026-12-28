import type { Card } from '@uh-no/rules';
import type { CSSProperties, ReactNode } from 'react';
import { CardFace } from '../CardFace.tsx';
import { cardName } from '../text.ts';
import back from './back.webp';
import { fanOf } from './fan.ts';
import front from './front.webp';

interface Props {
  cards: Card[];
  /** Nomor kartu yang sekarang bisa dibuang. */
  playable: readonly number[];
  onPlay: (card: Card) => void;
  /** Tombol di sebelah tangan. */
  children?: ReactNode;
}

/** Kartumu, dilihat seperti sedang kamu pegang: telunjuk di belakang kartu, jempol menjepit di depannya. */
export function Hand({ cards, playable, onPlay, children }: Props) {
  const fan = fanOf(cards.map((card) => playable.includes(card.id)));
  return (
    <div className="hand" style={{ '--fan-width': fan.width, '--pivot': fan.pivot } as CSSProperties}>
      <img className="grip" src={back} alt="" />
      {cards.map((card, i) => (
        <button key={card.id} className="hand-card" aria-label={cardName(card)} style={{ '--turn': `${fan.angles[i]}deg`, '--place': i } as CSSProperties}
          disabled={!playable.includes(card.id)} onClick={() => onPlay(card)}>
          <CardFace card={card} />
        </button>
      ))}
      <img key={cards.length} className="grip thumb" src={front} alt="" />
      {children}
    </div>
  );
}
