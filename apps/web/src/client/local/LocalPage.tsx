import { RoomScreen } from '../RoomScreen.tsx';
import { BotPage } from '../start/BotPage.tsx';
import { useCues } from '../useCues.ts';
import { useLocalRoom } from './useLocalRoom.ts';

export function LocalPage({ onLeave }: { onLeave: () => void }) {
  const { snapshot, error, send, start, restart } = useLocalRoom();
  useCues(snapshot?.view ?? null, null);
  if (!snapshot) return <BotPage onStart={start} onBack={onLeave} />;
  return <RoomScreen snapshot={snapshot} online error={error} send={send} onRestart={restart} onLeave={onLeave} />;
}
