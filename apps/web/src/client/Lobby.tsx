import { ADVANCE_PER_TABLE, tableCount } from '@uh-no/rules';
import { useState, type ReactNode } from 'react';
import { MAX_ROOM_PLAYERS, type ClientMessage, type RoomView } from '../shared/protocol.ts';
import { BotPicker, savedBotLevel } from './BotPicker.tsx';
import { EmoteBubble } from './emote/emotes.tsx';
import { StartButton, seatCounts } from './StartButton.tsx';
import type { Voice } from './voice/voice.ts';
import { VoiceButton, VoiceMark } from './voice/VoiceControls.tsx';

export function Lobby({ view, send, voice, tools }: {
  view: RoomView;
  send: (message: ClientMessage) => void;
  voice: Voice | null;
  tools: ReactNode;
}) {
  const isHost = view.hostId === view.youId;
  const { people } = seatCounts(view);
  const tables = tableCount(people);
  return (
    <main className="page">
      <div className="page-tools">{tools}</div>
      <h1 className="room-code"><span className="hint">Kode room</span> {view.code}</h1>
      <ShareLink code={view.code} />
      <VoiceButton voice={voice} wide />
      {isHost ? <StartButton view={view} onStart={() => send({ type: 'start' })} /> : <p>Menunggu host memulai.</p>}
      {tables > 1 ? (
        <p>Turnamen: {tables} meja main bersamaan, lalu {ADVANCE_PER_TABLE} teratas tiap meja masuk final.</p>
      ) : isHost && <RoomBots view={view} send={send} />}
      <h2>Sudah masuk ({people}/{MAX_ROOM_PLAYERS})</h2>
      <ul className="players">
        {view.players.map((player) => (
          <li key={player.id} className={player.connected ? '' : 'away'}>
            <span>{player.name} <VoiceMark player={player} /></span>
            <span className="hint">
              {[player.id === view.youId && 'kamu', player.id === view.hostId && 'host', player.bot && 'bot', !player.connected && 'terputus']
                .filter(Boolean).join(', ')}
            </span>
            <EmoteBubble playerId={player.id} />
          </li>
        ))}
      </ul>
    </main>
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
      <input readOnly value={link} aria-label="Link undangan" onFocus={(event) => event.target.select()} />
      {canShare ? (
        <button className="button" onClick={() => navigator.share({ title: 'Uh No!', text: `Main Uh No! yuk, kode room ${code}`, url: link }).catch(() => {})}>
          Bagikan
        </button>
      ) : canCopy && (
        <button className="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>
          {copied ? 'Tersalin' : 'Salin'}
        </button>
      )}
    </div>
  );
}
