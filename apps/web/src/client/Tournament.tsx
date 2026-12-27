import { ADVANCE_PER_TABLE } from '@uh-no/rules';
import type { ReactNode } from 'react';
import type { RoomView, TournamentView } from '../shared/protocol.ts';
import { Stage } from './start/Stage.tsx';
import { Countdown } from './TurnTimer.tsx';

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
  const nameOf = (id: string) => (id === view.youId ? 'Kamu' : names.get(id) ?? 'Pemain');
  const rank = yourTable === null ? null : tables[yourTable]!.standings.findIndex(({ id }) => id === view.youId) + 1;
  const running = tables.filter((table) => !table.done).length;

  return (
    <Stage color="blue" tools={tools}>
      <div className="tournament">
        <h1>
          {rank === null ? 'Turnamen sedang jalan'
            : rank <= ADVANCE_PER_TABLE ? 'Kamu lolos ke final!'
            : `Kamu gugur di peringkat ${rank}`}
        </h1>
        <p aria-live="polite">
          {finalMsLeft !== null ? <>Final mulai dalam <Countdown endsAt={receivedAt + finalMsLeft} /></>
            : <>Menunggu {running} meja lagi{roundMsLeft !== null && <>, paling lama <Countdown endsAt={receivedAt + roundMsLeft} /></>}</>}
        </p>
        {(rank === null || rank > ADVANCE_PER_TABLE) && <p>Kamu bisa menonton finalnya di sini.</p>}
        {tables.map((table, i) => (
          <section key={i} className="standings" aria-label={`Meja ${i + 1}`}>
            <h2>Meja {i + 1}{i === yourTable && ' (mejamu)'} <span className="hint">{table.done ? 'selesai' : 'masih main'}</span></h2>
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
          <span>{nameOf(id)}{i < advancing && <span className="hint"> lolos</span>}</span>
          <span>{cardCount === 0 ? 'habis' : `${cardCount} kartu`}</span>
        </li>
      ))}
    </ol>
  );
}
