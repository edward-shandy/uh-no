import { RoomScreen } from './RoomScreen.tsx';
import { END_TEXT } from './text.ts';
import { useCues } from './useCues.ts';
import { useRoom } from './useRoom.ts';

export function RoomPage({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const { snapshot, ended, ...connection } = useRoom(code, name);
  useCues(snapshot?.view ?? null, connection.heckle);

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
  if (!snapshot) {
    return (
      <main className="page">
        <p>Menyambung ke room {code}…</p>
        <button className="button" onClick={onLeave}>Ke halaman awal</button>
      </main>
    );
  }
  return <RoomScreen snapshot={snapshot} {...connection} onLeave={onLeave} />;
}
