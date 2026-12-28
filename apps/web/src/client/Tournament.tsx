import { ADVANCE_PER_TABLE } from '@uh-no/rules';
import type { ReactNode } from 'react';
import type { RoomView, TournamentView } from '../shared/protocol.ts';
import { Stage } from './start/Stage.tsx';
import { Countdown } from './TurnTimer.tsx';
import { say } from './i18n.ts';

interface Props {
  view: RoomView;
  tournament: TournamentView;
  receivedAt: number;
  tools: ReactNode;
}

/** Papan babak pertama, untuk yang mejanya sudah selesai dan yang hanya menonton. */
export function Tournament({ view, tournament, receivedAt, tools }: Props) {
  const { tables, yourTable, roundMsLeft, finalMsLeft } = tournament;
  const names = new Map(view.players.map((player) => [player.id, player.name]));
  const nameOf = (id: string) => (id === view.youId ? say('You') : names.get(id) ?? say('Player'));
  const rank = yourTable === null ? null : tables[yourTable]!.standings.findIndex(({ id }) => id === view.youId) + 1;
  const running = tables.filter((table) => !table.done).length;

  return (
    <Stage color="blue" tools={tools}>
      <div className="tournament">
        <h1>
          {rank === null ? say('Tournament in progress')
            : rank <= ADVANCE_PER_TABLE ? say('You’re in the final!')
            : say`You’re out, in place ${rank}`}
        </h1>
        <p aria-live="polite">
          {finalMsLeft !== null ? <>{say('The final starts in')} <Countdown endsAt={receivedAt + finalMsLeft} /></>
            : <>{running === 1 ? say('Waiting for 1 more table') : say`Waiting for ${running} more tables`}{roundMsLeft !== null && <>, {say('at most')} <Countdown endsAt={receivedAt + roundMsLeft} /></>}</>}
        </p>
        {(rank === null || rank > ADVANCE_PER_TABLE) && <p>{say('You can watch the final here.')}</p>}
        {tables.map((table, i) => (
          <section key={i} className="standings" aria-label={say`Table ${i + 1}`}>
            <h2>{i === yourTable ? say`Table ${i + 1} (yours)` : say`Table ${i + 1}`} <span className="hint">{table.done ? say('finished') : say('still playing')}</span></h2>
            <Standings standings={table.standings} nameOf={nameOf} advancing={table.done ? ADVANCE_PER_TABLE : 0} />
          </section>
        ))}
      </div>
    </Stage>
  );
}

export function Standings({ standings, nameOf, advancing = 0 }: {
  standings: TournamentView['tables'][number]['standings'];
  nameOf: (id: string) => string;
  advancing?: number;
}) {
  return (
    <ol>
      {standings.map(({ id, cardCount }, i) => (
        <li key={id} className={i < advancing ? 'advancing' : ''}>
          <span>{nameOf(id)}{i < advancing && <span className="hint"> {say('through')}</span>}</span>
          <span>{cardCount === 0 ? say('no cards left') : cardCount === 1 ? say('1 card') : say`${cardCount} cards`}</span>
        </li>
      ))}
    </ol>
  );
}
