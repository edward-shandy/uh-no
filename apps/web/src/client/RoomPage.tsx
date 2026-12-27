import { Lobby } from './Lobby.tsx';
import { Table } from './Table.tsx';
import { Tournament } from './Tournament.tsx';
import { END_TEXT, errorText } from './text.ts';
import { useCues } from './useCues.ts';
import { useRoom } from './useRoom.ts';

export function RoomPage({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const { snapshot, online, ended, error, heckle, heckleReadyAt, start, act, sendHeckle } = useRoom(code, name);
  useCues(snapshot?.view ?? null, heckle);

  if (ended) {
    const { title, body } = END_TEXT[ended];
    return (
      <main className="page">
        <h1>{title}</h1>
        <p>{body}</p>
        {ended === 'replaced' && (
          <button className="button primary" onClick={() => location.reload()}>Main di sini saja</button>
        )}
        <button className="button" onClick={onLeave}>Ke halaman awal</button>
      </main>
    );
  }
  if (!snapshot) return <main className="page"><p>Menyambung ke room {code}…</p></main>;

  const { view, receivedAt } = snapshot;
  const { game, tournament } = view;
  // Di babak pertama, yang tidak sedang main melihat papan semua meja.
  const showBoard = tournament?.stage === 'heats' && (!game || game.result);
  return (
    <>
      {showBoard ? <Tournament view={view} tournament={tournament} receivedAt={receivedAt} />
        : game ? <Table view={view} game={game} receivedAt={receivedAt} heckle={heckle} heckleReadyAt={heckleReadyAt}
            onAct={act} onStart={start} onHeckle={sendHeckle} />
        : <Lobby view={view} onStart={start} />}
      <div className="notice" role="status">
        {!online ? 'Koneksi putus, menyambung lagi…' : error && errorText(error.code)}
      </div>
    </>
  );
}
