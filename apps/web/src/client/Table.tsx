import { ADVANCE_PER_TABLE, COLORS, MAX_PLAYERS, isWild, type Card } from '@uh-no/rules';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TARGET_SCORE, type ClientMessage, type GameView, type PlayerAction, type RoomView, type TournamentView } from '../shared/protocol.ts';
import { Board } from './board/Board.tsx';
import { CardFace } from './CardFace.tsx';
import { EmoteBubble, EmoteButton } from './emote/emotes.tsx';
import { HeckleButtons } from './heckle/HeckleButtons.tsx';
import { HeckleOverlay } from './heckle/HeckleOverlay.tsx';
import { IngredientIcon } from './icons.tsx';
import { RoomBots } from './Lobby.tsx';
import { StartButton, seatCounts } from './StartButton.tsx';
import { Standings } from './Tournament.tsx';
import { Countdown, TurnTimer } from './TurnTimer.tsx';
import { COLOR_NAMES, cardName, describeEvent } from './text.ts';
import type { Heckle } from './useRoom.ts';

interface Props {
  view: RoomView;
  game: GameView;
  receivedAt: number;
  heckle: Heckle | null;
  heckleReadyAt: number;
  send: (message: ClientMessage) => void;
  /** Tombol suara dan menu. */
  tools: ReactNode;
  /** Ada orang lain di sini, jadi reaksi ada gunanya. */
  social: boolean;
}

const KIND_ORDER: Card['kind'][] = ['number', 'skip', 'reverse', 'draw2', 'wild', 'wild4'];

function sortHand(hand: readonly Card[]): Card[] {
  const rank = (card: Card) =>
    ('color' in card ? COLORS.indexOf(card.color) : COLORS.length) * 1000 +
    KIND_ORDER.indexOf(card.kind) * 10 + (card.kind === 'number' ? card.value : 0);
  return hand.toSorted((a, b) => rank(a) - rank(b));
}

export function Table({ view, game, receivedAt, heckle, heckleReadyAt, send, tools, social }: Props) {
  const [choosing, setChoosing] = useState<Card | null>(null);
  const onAct = (action: PlayerAction) => send({ type: 'action', action });
  const onStart = () => send({ type: 'start' });
  const { options } = game;
  const { tournament } = view;
  const names = new Map(view.players.map((player) => [player.id, player.name]));
  const nameOf = (id: string) => (id === view.youId ? 'Kamu' : names.get(id) ?? 'Pemain');
  const isAuto = view.players.find((player) => player.id === view.youId)?.auto ?? false;
  const isMyTurn = game.turnId === view.youId && !game.result;
  /** Di luar giliran, kartu hanya bisa dibuang kalau persis sama dengan kartu teratas. */
  const canJumpIn = !isMyTurn && options.play.length > 0;
  const isPlaying = game.seats.some((seat) => seat.id === view.youId);
  // Pilihan warna batal sendiri kalau kartunya sudah tidak bisa dibuang.
  const pending = choosing && options.play.includes(choosing.id) ? choosing : null;

  function playCard(card: Card) {
    if (isWild(card)) setChoosing(card);
    else onAct({ type: 'play', cardId: card.id });
  }

  return (
    <main className={`table ${isMyTurn ? 'my-turn' : ''} ${canJumpIn ? 'jump-in' : ''}`}>
      {tournament?.roundMsLeft != null && (
        <p className="round">
          <strong>{tournament.stage === 'final' ? 'Final' : `Meja ${tournament.yourTable! + 1}`}</strong>
          {tournament.stage === 'final' ? 'satu ronde, satu juara' : `${ADVANCE_PER_TABLE} teratas lolos`}
          <Countdown endsAt={receivedAt + tournament.roundMsLeft} />
        </p>
      )}
      <Board view={view} game={game} onAct={onAct} tools={<>
        {social && isPlaying && <EmoteButton onEmote={(kind) => send({ type: 'emote', kind })} />}
        {tools}
      </>}>
        <HeckleOverlay heckle={heckle} nameOf={nameOf} />
      </Board>

      {game.turnMsLeft !== null && <TurnTimer endsAt={receivedAt + game.turnMsLeft} audible={isMyTurn} />}
      <p className="event" aria-live="polite">{view.event && describeEvent(view.event, nameOf)}</p>

      {game.result && tournament ? (
        <FinalResult view={view} tournament={tournament} winnerId={game.result.winnerId} nameOf={nameOf} onStart={onStart} />
      ) : game.result ? (
        <Result view={view} result={game.result} nameOf={nameOf} send={send} />
      ) : isPlaying ? (
        <section className="mine" aria-label="Kartumu">
          {isAuto && (
            <div className="auto">
              <span>Kamu lagi main otomatis.</span>
              <button className="button primary" onClick={() => send({ type: 'auto', on: false })}>Aku balik</button>
            </div>
          )}
          <div className="mine-bar">
            <EmoteBubble playerId={view.youId} />
            <h2>{isMyTurn ? 'Giliranmu!' : canJumpIn ? 'Kartumu sama, rebut!' : `Giliran ${nameOf(game.turnId)}`}</h2>
            {options.pass && <button className="button" onClick={() => onAct({ type: 'pass' })}>Simpan kartu</button>}
            {options.ready && <button className="button shout" onClick={() => onAct({ type: 'ready' })}>Siap!</button>}
          </div>
          <div className={`hand ${game.hand.length > 10 ? 'crowded' : ''}`}>
            {sortHand(game.hand).map((card) => (
              <button key={card.id} className="hand-card" aria-label={cardName(card)}
                disabled={!options.play.includes(card.id)} onClick={() => playCard(card)}>
                <CardFace card={card} />
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="mine spectator" aria-label="Penonton">
          <h2>{tournament ? 'Kamu menonton final.' : 'Ronde ini sudah jalan. Kamu ikut di ronde berikutnya.'}</h2>
          <HeckleButtons readyAt={heckleReadyAt} onHeckle={(kind) => send({ type: 'heckle', kind })} />
        </section>
      )}

      {pending && (
        <ColorPicker
          card={pending}
          onPick={(color) => {
            setChoosing(null);
            onAct({ type: 'play', cardId: pending.id, color });
          }}
          onCancel={() => setChoosing(null)}
        />
      )}
    </main>
  );
}

function Result({ view, result, nameOf, send }: {
  view: RoomView;
  result: NonNullable<GameView['result']>;
  nameOf: (id: string) => string;
  send: (message: ClientMessage) => void;
}) {
  const isHost = view.hostId === view.youId;
  const champion = view.championId;
  return (
    <section className="result">
      <h2>{champion ? `${nameOf(champion)} juara!` : `${nameOf(result.winnerId)} menang!`}</h2>
      <p>Dapat {result.points} poin dari sisa kartu lawan. {!champion && `Juaranya yang duluan sampai ${TARGET_SCORE}.`}</p>
      {isHost ? (
        <>
          <StartButton view={view} onStart={() => send({ type: 'start' })} again={champion ? 'Main dari awal' : 'Ronde berikutnya'} />
          {seatCounts(view).people <= MAX_PLAYERS && (
            <details>
              <summary>Atur bot</summary>
              <RoomBots view={view} send={send} />
            </details>
          )}
        </>
      ) : (
        <p>Menunggu host memulai ronde berikutnya.</p>
      )}
      <ol>
        {view.players.toSorted((a, b) => b.score - a.score).map((player) => (
          <li key={player.id}><span>{nameOf(player.id)}</span> <span>{player.score}</span></li>
        ))}
      </ol>
    </section>
  );
}

function FinalResult({ view, tournament, winnerId, nameOf, onStart }: {
  view: RoomView;
  tournament: TournamentView;
  winnerId: string;
  nameOf: (id: string) => string;
  onStart: () => void;
}) {
  const { standings } = tournament.tables[0]!;
  return (
    <section className="result">
      <h2>{nameOf(winnerId)} juara turnamen!</h2>
      {standings[0]!.cardCount > 0 && <p>Waktu final habis, jadi yang kartunya paling sedikit menang.</p>}
      {view.hostId === view.youId ? <StartButton view={view} onStart={onStart} /> : <p>Menunggu host memulai lagi.</p>}
      <Standings standings={standings} nameOf={nameOf} />
    </section>
  );
}

function ColorPicker({ card, onPick, onCancel }: {
  card: Card;
  onPick: (color: (typeof COLORS)[number]) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="picker" aria-label={`Pilih warna untuk ${cardName(card)}`} onClose={onCancel}>
      <h2>Pilih warna</h2>
      <div className="picker-colors">
        {COLORS.map((color) => (
          <button key={color} className={`picker-color ${color}`} onClick={() => onPick(color)}>
            <IngredientIcon color={color} /> {COLOR_NAMES[color]}
          </button>
        ))}
      </div>
      <button className="button" onClick={onCancel}>Batal</button>
    </dialog>
  );
}
