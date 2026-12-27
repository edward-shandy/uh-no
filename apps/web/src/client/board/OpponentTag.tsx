import { looksOf, type Look } from '../avatar/looks.ts';
import { EmoteBubble } from '../emote/emotes.tsx';
import { VoiceMark } from '../voice/VoiceControls.tsx';
import type { GameView, PlayerAction, RoomView } from '../../shared/protocol.ts';

export interface BoardProps {
  view: RoomView;
  game: GameView;
  onAct: (action: PlayerAction) => void;
}

export interface Opponent {
  id: string;
  name: string;
  cardCount: number;
  ready: boolean;
  connected: boolean;
  auto: boolean;
  voice: number | null;
  look: Look;
  isTurn: boolean;
  catchable: boolean;
}

/** Lawan diurutkan mulai dari kursi setelah kamu. Kalau kamu hanya menonton, isinya semua pemain. */
export function opponentsOf({ view, game }: Pick<BoardProps, 'view' | 'game'>): Opponent[] {
  const mySeat = game.seats.findIndex((seat) => seat.id === view.youId);
  const players = new Map(view.players.map((player) => [player.id, player]));
  const looks = looksOf(view.players);
  return [...game.seats.slice(mySeat + 1), ...game.seats.slice(0, Math.max(mySeat, 0))].map((seat) => ({
    ...seat,
    name: players.get(seat.id)?.name ?? 'Pemain',
    connected: players.get(seat.id)?.connected ?? false,
    auto: players.get(seat.id)?.auto ?? false,
    voice: players.get(seat.id)?.voice ?? null,
    look: looks.get(seat.id) ?? { kind: 'person', index: 0 },
    isTurn: seat.id === game.turnId && !game.result,
    catchable: game.options.catch.includes(seat.id),
  }));
}

export function opponentClass({ isTurn, connected }: Opponent): string {
  return `opponent ${isTurn ? 'turn' : ''} ${connected ? '' : 'away'}`;
}

export function OpponentTag({ opponent, onAct }: { opponent: Opponent; onAct: BoardProps['onAct'] }) {
  return (
    <>
      <EmoteBubble playerId={opponent.id} />
      <VoiceMark player={opponent} />
      <span className="opponent-name">{opponent.name}</span>
      {opponent.catchable ? (
        <button className="button shout" aria-label={`Tangkap ${opponent.name}`}
          onClick={() => onAct({ type: 'catch', targetId: opponent.id })}>Kena!</button>
      ) : (
        <>
          {!opponent.connected ? <span className="hint">putus</span> : opponent.auto && <span className="hint">auto</span>}
          {opponent.ready && <span className="hint">Uh No!</span>}
          <span className="count">{opponent.cardCount}<span className="sr-only"> kartu</span></span>
        </>
      )}
    </>
  );
}
