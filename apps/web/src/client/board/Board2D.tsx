import { CardBack, CardFace } from '../CardFace.tsx';
import { ColorIcon } from '../icons.tsx';
import { COLOR_NAMES, cardName } from '../text.ts';
import { OpponentTag, opponentClass, opponentsOf, type BoardProps } from './OpponentTag.tsx';
import { restingPlace, useDiscards } from './discards.ts';
import { say } from '../i18n.ts';

export function Board2D({ view, game, onAct }: BoardProps) {
  const discards = useDiscards(game.topCard, view.event);
  return (
    <>
      <section aria-label={say('Opponents')}>
        <p className="direction">
          {say('Direction of play')} <span aria-hidden="true">{game.direction === 1 ? '→' : '←'}</span>
          <span className="sr-only">{game.direction === 1 ? say('forward') : say('backward')}</span>
        </p>
        <ul className="opponents">
          {opponentsOf({ view, game }).map((opponent) => (
            <li key={opponent.id} className={opponentClass(opponent)}>
              <OpponentTag opponent={opponent} />
            </li>
          ))}
        </ul>
      </section>

      {!game.result && (
        <section className="center" aria-label={say('Table')}>
          <button className="pile" disabled={!game.options.draw} onClick={() => onAct({ type: 'draw' })}>
            <CardBack />
            <span>{say('Draw a card')}</span>
          </button>
          <div className="pile">
            <div className="messy" role="img" aria-label={say`Top card: ${cardName(game.topCard)}`}>
              {discards.map(({ key, card }) => {
                const { degrees, x, y } = restingPlace(key);
                return (
                  <span key={key} style={{ transform: `translate(${x * 100}%, ${y * 71}%) rotate(${-degrees}deg)` }}>
                    <span className="top-card"><CardFace card={card} /></span>
                  </span>
                );
              })}
            </div>
            <span className={`color-tag ${game.activeColor}`}>
              <ColorIcon color={game.activeColor} /> {COLOR_NAMES[game.activeColor]}
            </span>
          </div>
        </section>
      )}
    </>
  );
}
