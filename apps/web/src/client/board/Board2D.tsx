import { CardFace } from '../CardFace.tsx';
import { IngredientIcon } from '../icons.tsx';
import { COLOR_NAMES, cardName } from '../text.ts';
import { OpponentTag, opponentClass, opponentsOf, type BoardProps } from './OpponentTag.tsx';

export function Board2D({ view, game, onAct }: BoardProps) {
  return (
    <>
      <section aria-label="Lawan">
        <p className="direction">
          Arah giliran <span aria-hidden="true">{game.direction === 1 ? '→' : '←'}</span>
          <span className="sr-only">{game.direction === 1 ? 'maju' : 'mundur'}</span>
        </p>
        <ul className="opponents">
          {opponentsOf({ view, game }).map((opponent) => (
            <li key={opponent.id} className={opponentClass(opponent)}>
              <OpponentTag opponent={opponent} onAct={onAct} />
            </li>
          ))}
        </ul>
      </section>

      {!game.result && (
        <section className="center" aria-label="Meja">
          <button className="pile" disabled={!game.options.draw} onClick={() => onAct({ type: 'draw' })}>
            <span className="card back" aria-hidden="true"><span className="card-symbol">!</span></span>
            <span>Ambil kartu</span>
          </button>
          <div className="pile">
            <div key={game.topCard.id} className="top-card" role="img" aria-label={`Kartu teratas: ${cardName(game.topCard)}`}>
              <CardFace card={game.topCard} />
            </div>
            <span className={`color-tag ${game.activeColor}`}>
              <IngredientIcon color={game.activeColor} /> {COLOR_NAMES[game.activeColor]}
            </span>
          </div>
        </section>
      )}
    </>
  );
}
