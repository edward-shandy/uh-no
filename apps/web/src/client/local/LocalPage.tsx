import type { BotLevel } from '@uh-no/rules';
import { useState } from 'react';
import { BotPicker, savedBotLevel } from '../BotPicker.tsx';
import { Menu } from '../menu/Menu.tsx';
import { RoomScreen } from '../RoomScreen.tsx';
import { useCues } from '../useCues.ts';
import { useLocalRoom } from './useLocalRoom.ts';

export function LocalPage({ onLeave }: { onLeave: () => void }) {
  const { snapshot, error, send, start, restart } = useLocalRoom();
  useCues(snapshot?.view ?? null, null);
  if (!snapshot) return <LocalSetup onStart={start} onLeave={onLeave} />;
  return <RoomScreen snapshot={snapshot} online error={error} send={send} onRestart={restart} onLeave={onLeave} />;
}

function LocalSetup({ onStart, onLeave }: { onStart: (bots: number, level: BotLevel) => void; onLeave: () => void }) {
  const [bots, setBots] = useState(3);
  const [level, setLevel] = useState(savedBotLevel);
  return (
    <main className="page">
      <div className="page-tools"><Menu /></div>
      <h1>Main lawan bot</h1>
      <p>Jalan di perangkatmu sendiri, tanpa internet dan tanpa batas waktu giliran.</p>
      <BotPicker count={bots} min={1} level={level} onChange={(count, next) => {
        setBots(count);
        setLevel(next);
      }} />
      <button className="button primary" onClick={() => onStart(bots, level)}>Mulai lawan {bots} bot</button>
      <button className="button" onClick={onLeave}>Kembali</button>
    </main>
  );
}
