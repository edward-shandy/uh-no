import { useEffect, useState } from 'react';
import { ROOM_CODE_PATTERN } from '../shared/protocol.ts';
import { Home } from './Home.tsx';
import { LocalPage } from './local/LocalPage.tsx';
import { NameForm } from './NameForm.tsx';
import { RoomPage } from './RoomPage.tsx';
import { loadSession, saveSession } from './session.ts';

const BOT_PATH = '/bot';

/** Alamatnya: / untuk halaman awal, /KODE untuk room, dan /bot untuk main sendiri lawan bot. */
export function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPopState = () => setPath(location.pathname);
    addEventListener('popstate', onPopState);
    return () => removeEventListener('popstate', onPopState);
  }, []);
  const navigate = (next: string) => {
    history.pushState(null, '', next);
    setPath(next);
  };

  if (path === BOT_PATH) return <LocalPage onLeave={() => navigate('/')} />;
  const code = path.slice(1).toUpperCase();
  if (!ROOM_CODE_PATTERN.test(code)) return <Home onEnter={(next) => navigate(`/${next}`)} onPlayBots={() => navigate(BOT_PATH)} />;
  return <RoomGate key={code} code={code} onLeave={() => navigate('/')} />;
}

/** Yang datang dari link belum punya nama, jadi ditanya dulu. */
function RoomGate({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [name, setName] = useState(() => loadSession(code)?.name ?? null);
  if (name !== null) return <RoomPage code={code} name={name} onLeave={onLeave} />;
  return (
    <main className="page">
      <h1>Gabung ke room {code}</h1>
      <NameForm
        submitLabel="Gabung"
        onSubmit={(value) => {
          saveSession(code, { name: value });
          setName(value);
        }}
      />
    </main>
  );
}
