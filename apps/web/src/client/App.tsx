import { useCallback, useEffect, useState } from 'react';
import { ROOM_CODE_PATTERN } from '../shared/protocol.ts';
import { LocalPage } from './local/LocalPage.tsx';
import { RoomPage } from './RoomPage.tsx';
import { loadSession } from './session.ts';
import { CreatePage } from './start/CreatePage.tsx';
import { HelpPage } from './start/HelpPage.tsx';
import { Home } from './start/Home.tsx';
import { JoinPage } from './start/JoinPage.tsx';
import { PATHS } from './start/paths.ts';

/** Alamatnya: /KODE untuk room, sisanya ada di paths.ts. Yang tidak dikenal membuka halaman awal. */
export function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPopState = () => setPath(location.pathname);
    addEventListener('popstate', onPopState);
    return () => removeEventListener('popstate', onPopState);
  }, []);
  const navigate = useCallback((next: string) => {
    history.pushState(null, '', next);
    setPath(next);
    scrollTo(0, 0);
  }, []);
  const goHome = () => navigate(PATHS.home);
  const enter = (code: string) => navigate(`/${code}`);

  switch (path) {
    case PATHS.create:
      return <CreatePage onEnter={enter} onBack={goHome} />;
    case PATHS.join:
      return <JoinPage onEnter={enter} onBack={goHome} />;
    case PATHS.bots:
      return <LocalPage onLeave={goHome} />;
    case PATHS.help:
      return <HelpPage onPlay={() => navigate(PATHS.bots)} onBack={goHome} />;
  }
  const code = path.slice(1).toUpperCase();
  if (!ROOM_CODE_PATTERN.test(code)) return <Home onOpen={navigate} />;
  return <RoomGate key={code} code={code} onLeave={goHome} />;
}

/** Yang datang dari link belum punya nama, jadi ditanya dulu. */
function RoomGate({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [name, setName] = useState(() => loadSession(code)?.name ?? null);
  if (name === null) return <JoinPage code={code} onEnter={() => setName(loadSession(code)!.name)} onBack={onLeave} />;
  return <RoomPage code={code} name={name} onLeave={onLeave} />;
}
