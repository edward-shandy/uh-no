import type { ClientMessage, RoomError } from '../shared/protocol.ts';
import { EmoteContext, type Emotes } from './emote/emotes.tsx';
import { Lobby } from './Lobby.tsx';
import { Menu } from './menu/Menu.tsx';
import { Pulse } from './pulse/Pulse.tsx';
import { Table } from './Table.tsx';
import { Tournament } from './Tournament.tsx';
import { errorText } from './text.ts';
import type { Heckle, Snapshot } from './useRoom.ts';
import type { Voice } from './voice/voice.ts';
import { VoiceButton, VoiceProvider } from './voice/VoiceControls.tsx';
import { say } from './i18n.ts';

/** Semua yang dibutuhkan layar permainan, dari server atau dari permainan di perangkat ini. */
export interface RoomScreenProps {
  snapshot: Snapshot;
  online: boolean;
  error: { code: RoomError } | null;
  send: (message: ClientMessage) => void;
  onLeave: () => void;
  /** Hanya untuk main lawan bot di perangkat ini. */
  onRestart?: () => void;
  heckle?: Heckle | null;
  heckleReadyAt?: number;
  emotes?: Emotes;
  voice?: Voice | null;
}

const NO_EMOTES: Emotes = {};

export function RoomScreen({
  snapshot: { view, receivedAt }, online, error, send, onLeave, onRestart, heckle = null, heckleReadyAt = 0, emotes = NO_EMOTES, voice = null,
}: RoomScreenProps) {
  const { game, tournament } = view;
  const me = view.players.find((player) => player.id === view.youId);
  const isPlaying = Boolean(game && !game.result && game.seats.some((seat) => seat.id === view.youId));
  const menu = (
    <Menu voice={voice} onLeave={onLeave} onRestart={onRestart}
      auto={isPlaying ? { on: me?.auto ?? false, set: (on) => send({ type: 'auto', on }) } : undefined} />
  );
  const pulse = <Pulse online={onRestart === undefined} />;
  // Di babak pertama, yang tidak sedang main melihat papan semua meja.
  const showBoard = tournament?.stage === 'heats' && (!game || game.result);
  return (
    <VoiceProvider voice={voice}>
      <EmoteContext value={emotes}>
        {showBoard ? (
          <Tournament view={view} tournament={tournament} receivedAt={receivedAt} tools={<>{pulse}<VoiceButton voice={voice} />{menu}</>} />
        ) : game ? (
          <Table view={view} game={game} receivedAt={receivedAt} heckle={heckle} heckleReadyAt={heckleReadyAt} send={send}
            tools={<>{pulse}<VoiceButton voice={voice} />{menu}</>} social={onRestart === undefined} />
        ) : (
          <Lobby view={view} send={send} voice={voice} tools={<>{pulse}{menu}</>} />
        )}
      </EmoteContext>
      <div className="notice" role="status">
        {!online ? say('Connection lost, reconnecting…') : error && errorText(error.code)}
      </div>
    </VoiceProvider>
  );
}
