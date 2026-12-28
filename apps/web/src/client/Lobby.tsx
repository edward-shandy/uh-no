import { ADVANCE_PER_TABLE, MAX_PLAYERS, tableCount } from '@uh-no/rules';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { MAX_ROOM_PLAYERS, type ClientMessage, type PlayerView, type RoomView } from '../shared/protocol.ts';
import { LOOK_COLORS, looksOf, type Look } from './avatar/looks.ts';
import { Portrait } from './avatar/Portrait.tsx';
import { BotPicker, savedBotLevel } from './BotPicker.tsx';
import { EmoteBubble } from './emote/emotes.tsx';
import { UiIcon } from './icons.tsx';
import { CodeCards } from './start/CodeCards.tsx';
import { Stage } from './start/Stage.tsx';
import { StartButton, seatCounts } from './StartButton.tsx';
import type { Voice } from './voice/voice.ts';
import { VoiceButton, VoiceMark } from './voice/VoiceControls.tsx';
import { say } from './i18n.ts';

export function Lobby({ view, send, voice, tools }: {
  view: RoomView;
  send: (message: ClientMessage) => void;
  voice: Voice | null;
  tools: ReactNode;
}) {
  const isHost = view.hostId === view.youId;
  const { people } = seatCounts(view);
  const tables = tableCount(people);
  const looks = looksOf(view.players);
  const free = Math.max(MAX_PLAYERS - view.players.length, 0);
  return (
    <Stage color="red" lead={<VoiceButton voice={voice} wide />} tools={tools}>
      <div className="lobby">
        <section className="invite" aria-label={say('Invite friends')}>
          <h1>{say('Room code')} <span className="sr-only">{view.code}</span><CodeCards code={view.code} /></h1>
          <ShareLink code={view.code} />
        </section>
        <section>
          <h2>{say`Players (${people}/${MAX_ROOM_PLAYERS})`}</h2>
          <ul className="players">
            {view.players.map((player) => <Seat key={player.id} view={view} player={player} look={looks.get(player.id)!} />)}
            {Array.from({ length: free }, (_, i) => <li key={i} className="free" aria-hidden="true" />)}
          </ul>
        </section>
        <div className="panel">
          {tables > 1 ? (
            <p>{say`Tournament: ${tables} tables play at once, then the top ${ADVANCE_PER_TABLE} of each table reach the final.`}</p>
          ) : isHost && <RoomBots view={view} send={send} />}
          {isHost ? <StartButton view={view} onStart={() => send({ type: 'start' })} /> : <p>{say('Waiting for the host to start.')}</p>}
        </div>
      </div>
    </Stage>
  );
}

function Seat({ view, player, look }: { view: RoomView; player: PlayerView; look: Look }) {
  const notes = [player.id === view.youId && say('you'), player.id === view.hostId && say('host'), player.bot && say('bot'), !player.connected && say('offline')].filter(Boolean);
  return (
    <li className={player.connected ? '' : 'away'} style={{ '--look': LOOK_COLORS[look.index] } as CSSProperties}>
      <Portrait look={look} />
      <span className="seat-name">{player.name} <VoiceMark player={player} /></span>
      {notes.length > 0 && <span className="seat-notes">{notes.join(', ')}</span>}
      <EmoteBubble playerId={player.id} />
    </li>
  );
}

/** Untuk host: isi kursi kosong dengan bot. */
export function RoomBots({ view, send }: { view: RoomView; send: (message: ClientMessage) => void }) {
  const bots = view.players.filter((player) => player.bot !== null);
  return (
    <BotPicker count={bots.length} level={bots[0]?.bot ?? savedBotLevel()} onChange={(count, level) => send({ type: 'bots', count, level })} />
  );
}

function ShareLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/${code}`;
  // Di HP, menu berbagi langsung menawarkan WhatsApp dan teman-temannya.
  const canShare = 'share' in navigator && matchMedia('(pointer: coarse)').matches;
  // Keduanya cuma ada di HTTPS atau localhost, jadi link-nya selalu tampil untuk disalin manual.
  const canCopy = 'clipboard' in navigator;
  return (
    <div className="share">
      <input readOnly value={link} aria-label={say('Invite link')} onFocus={(event) => event.target.select()} />
      {canShare ? (
        <button className="button" onClick={() => navigator.share({ title: 'Uh No!', text: say`Let’s play Uh No! Room code ${code}`, url: link }).catch(() => {})}>
          <UiIcon name="share" /> {say('Share')}
        </button>
      ) : canCopy && (
        <button className="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>
          <UiIcon name={copied ? 'check' : 'copy'} /> {copied ? say('Copied') : say('Copy')}
        </button>
      )}
    </div>
  );
}
