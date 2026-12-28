import type { ReactNode } from 'react';
import type { GameView, PlayerAction, RoomView } from '../shared/protocol.ts';
import { LOOK_COLORS, looksOf } from './avatar/looks.ts';
import { Portrait } from './avatar/Portrait.tsx';
import { CardFace } from './CardFace.tsx';
import { say } from './i18n.ts';
import { TurnTimer } from './TurnTimer.tsx';
import { describeEvent } from './text.ts';

interface Props {
  view: RoomView;
  game: GameView;
  receivedAt: number;
  nameOf: (id: string) => string;
  canJumpIn: boolean;
  onAct: (action: PlayerAction) => void;
  /** Tombol lain di sebelah kabarnya. */
  children?: ReactNode;
}

/** Kabar di atas tanganmu: giliran siapa, dan apa yang barusan terjadi. Pemainnya belum tentu sedang kamu lihat. */
export function TurnBar({ view, game, receivedAt, nameOf, canJumpIn, onAct, children }: Props) {
  const { event, youId } = view;
  const mine = game.turnId === youId;
  const look = looksOf(view.players).get(game.turnId);
  return (
    <div className={`turn-card ${mine ? 'mine-now' : canJumpIn ? 'jump-now' : ''}`}>
      <span className="turn-face" key={game.turnId} style={{ background: look && LOOK_COLORS[look.index] }}>{look && <Portrait look={look} />}</span>
      <div className="turn-text">
        <h2>{mine ? say('Your turn!') : canJumpIn ? say('Same card, jump in!') : say`${nameOf(game.turnId)}’s turn`}</h2>
        <p className="event" aria-live="polite">{event && describeEvent(event, youId, nameOf)}</p>
        {game.turnMsLeft !== null && <TurnTimer endsAt={receivedAt + game.turnMsLeft} audible={mine} />}
      </div>
      {event?.card && <span className="turn-played" key={event.seq}><CardFace card={event.card} /></span>}
      <div className="turn-actions">
        {game.options.catch.map((id) => (
          <button key={id} className="button shout" aria-label={say`Catch ${nameOf(id)}`} onClick={() => onAct({ type: 'catch', targetId: id })}>
            <small>{nameOf(id)}</small>{say('Caught!')}
          </button>
        ))}
        {children}
      </div>
    </div>
  );
}
