import { RoomScreen } from './RoomScreen.tsx';
import help from './start/help.webp';
import join from './start/join.webp';
import { Stage, Talk } from './start/Stage.tsx';
import { END_TEXT } from './text.ts';
import { useCues } from './useCues.ts';
import { useRoom } from './useRoom.ts';

export function RoomPage({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const { snapshot, ended, ...connection } = useRoom(code, name);
  useCues(snapshot?.view ?? null, connection.heckle);

  if (ended) {
    const { title, body } = END_TEXT[ended];
    return (
      <Stage color="blue">
        <Talk image={ended === 'replaced' ? join : help}>
          <h1>{title}</h1>
          <p>{body}</p>
          {ended === 'replaced' && <button className="button play" onClick={() => location.reload()}>Main di sini saja</button>}
          <button className="button" onClick={onLeave}>Ke halaman awal</button>
        </Talk>
      </Stage>
    );
  }
  if (!snapshot) {
    return (
      <Stage color="red" tools={null}>
        <div className="connecting">
          <p>Menyambung ke room {code}…</p>
          <button className="button" onClick={onLeave}>Ke halaman awal</button>
        </div>
      </Stage>
    );
  }
  return <RoomScreen snapshot={snapshot} {...connection} onLeave={onLeave} />;
}
