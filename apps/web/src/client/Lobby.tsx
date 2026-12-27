import { ADVANCE_PER_TABLE, tableCount } from '@uh-no/rules';
import { useState } from 'react';
import { MAX_ROOM_PLAYERS, type RoomView } from '../shared/protocol.ts';
import { StartButton, presentCount } from './StartButton.tsx';

export function Lobby({ view, onStart }: { view: RoomView; onStart: () => void }) {
  const isHost = view.hostId === view.youId;
  const present = presentCount(view);
  const tables = tableCount(present);
  return (
    <main className="page">
      <h1 className="room-code"><span className="hint">Kode room</span> {view.code}</h1>
      <ShareLink code={view.code} />
      {isHost ? <StartButton view={view} onStart={onStart} /> : <p>Menunggu host memulai.</p>}
      {tables > 1 && (
        <p>Turnamen: {tables} meja main bersamaan, lalu {ADVANCE_PER_TABLE} teratas tiap meja masuk final.</p>
      )}
      <h2>Sudah masuk ({present}/{MAX_ROOM_PLAYERS})</h2>
      <ul className="players">
        {view.players.map((player) => (
          <li key={player.id} className={player.connected ? '' : 'away'}>
            {player.name}
            <span className="hint">
              {[player.id === view.youId && 'kamu', player.id === view.hostId && 'host', !player.connected && 'terputus']
                .filter(Boolean).join(', ')}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}

function ShareLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/${code}`;
  // Clipboard cuma ada di HTTPS atau localhost, jadi link-nya selalu tampil untuk disalin manual.
  const canCopy = 'clipboard' in navigator;
  return (
    <div className="share">
      <input readOnly value={link} aria-label="Link undangan" onFocus={(event) => event.target.select()} />
      {canCopy && (
        <button className="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>
          {copied ? 'Tersalin' : 'Salin'}
        </button>
      )}
    </div>
  );
}
