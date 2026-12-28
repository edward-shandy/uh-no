import { ADVANCE_PER_TABLE, COLORS, MAX_PLAYERS, isWild, type Card, type Color } from '@uh-no/rules';
import { useState, type ReactNode } from 'react';
import { TARGET_SCORE, type ClientMessage, type GameView, type PlayerAction, type RoomView, type TournamentView } from '../shared/protocol.ts';
import { looksOf } from './avatar/looks.ts';
import { Portrait } from './avatar/Portrait.tsx';
import { Board } from './board/Board.tsx';
import { BUBBLE, FOUR_COLORS } from './cardArt.ts';
import { EmoteBubble, EmoteButton } from './emote/emotes.tsx';
import { Hand } from './hand/Hand.tsx';
import { HeckleButtons } from './heckle/HeckleButtons.tsx';
import { HeckleOverlay } from './heckle/HeckleOverlay.tsx';
import { say } from './i18n.ts';
import { ColorIcon, UiIcon } from './icons.tsx';
import { RoomBots } from './Lobby.tsx';
import { Modal } from './menu/Modal.tsx';
import { StartButton, seatCounts } from './StartButton.tsx';
import { Standings } from './Tournament.tsx';
import { TurnBar } from './TurnBar.tsx';
import { Countdown } from './TurnTimer.tsx';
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
  const nameOf = (id: string) => (id === view.youId ? say('You') : names.get(id) ?? say('Player'));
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
    <main className={`table ${game.activeColor} ${isMyTurn ? 'my-turn' : ''} ${canJumpIn ? 'jump-in' : ''}`}>
      {tournament?.roundMsLeft != null && (
        <p className="round">
          <strong>{tournament.stage === 'final' ? say('Final') : say`Table ${tournament.yourTable! + 1}`}</strong>
          {tournament.stage === 'final' ? say('one round, one champion') : say`top ${ADVANCE_PER_TABLE} go through`}
          <Countdown endsAt={receivedAt + tournament.roundMsLeft} />
        </p>
      )}
      <Board view={view} game={game} onAct={onAct} tools={<>
        {social && isPlaying && <EmoteButton onEmote={(kind) => send({ type: 'emote', kind })} />}
        {tools}
      </>}>
        <HeckleOverlay heckle={heckle} youId={view.youId} nameOf={nameOf} />
      </Board>

      {game.result ? (
        <p className="event" aria-live="polite">{view.event && describeEvent(view.event, view.youId, nameOf)}</p>
      ) : (
        <TurnBar view={view} game={game} receivedAt={receivedAt} nameOf={nameOf} canJumpIn={canJumpIn} onAct={onAct}>
          {options.pass && <button className="button" onClick={() => onAct({ type: 'pass' })}>{say('Keep the card')}</button>}
          {isAuto && isPlaying && (
            <button className="button primary" onClick={() => send({ type: 'auto', on: false })}><small>{say('Autoplay is on.')}</small>{say('I’m back')}</button>
          )}
        </TurnBar>
      )}

      {game.result && tournament ? (
        <FinalResult view={view} tournament={tournament} winnerId={game.result.winnerId} nameOf={nameOf} onStart={onStart} />
      ) : game.result ? (
        <Result view={view} result={game.result} nameOf={nameOf} send={send} />
      ) : isPlaying ? (
        <section className="mine" aria-label={say('Your cards')}>
          <EmoteBubble playerId={view.youId} />
          <Hand cards={sortHand(game.hand)} playable={options.play} onPlay={playCard}>
            {options.ready && (
              <button className="shout-bubble" onClick={() => onAct({ type: 'ready' })}>
                <svg viewBox="-4 -1 108 104" aria-hidden="true"><path d={BUBBLE} /></svg>
                <span>Uh No!</span>
              </button>
            )}
          </Hand>
        </section>
      ) : (
        <section className="mine spectator" aria-label={say('Spectator')}>
          <h2>{tournament ? say('You’re watching the final.') : say('This round has already started. You’ll join the next one.')}</h2>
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
      <Winner view={view} id={result.winnerId} title={
        champion ? (champion === view.youId ? say('You’re the champion!') : say`${nameOf(champion)} is the champion!`)
        : result.winnerId === view.youId ? say('You win!') : say`${nameOf(result.winnerId)} wins!`
      }>
        {say`${result.points} points from the cards left in other hands.`} {!champion && say`First to ${TARGET_SCORE} is the champion.`}
      </Winner>
      {isHost ? (
        <>
          <StartButton view={view} onStart={() => send({ type: 'start' })} again={champion ? say('Play again') : say('Next round')} />
          {seatCounts(view).people <= MAX_PLAYERS && (
            <details>
              <summary>{say('Change bots')} <UiIcon name="chevron" /></summary>
              <RoomBots view={view} send={send} />
            </details>
          )}
        </>
      ) : (
        <p>{say('Waiting for the host to start the next round.')}</p>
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
      <Winner view={view} id={winnerId} title={winnerId === view.youId ? say('You won the tournament!') : say`${nameOf(winnerId)} won the tournament!`}>
        {standings[0]!.cardCount > 0 && say('Time ran out, so the player with the fewest cards wins.')}
      </Winner>
      {view.hostId === view.youId ? <StartButton view={view} onStart={onStart} /> : <p>{say('Waiting for the host to start again.')}</p>}
      <Standings standings={standings} nameOf={nameOf} />
    </section>
  );
}

/** Kepala hasil ronde: pemenangnya di atas warna yang terakhir berlaku. */
function Winner({ view, id, title, children }: { view: RoomView; id: string; title: string; children: ReactNode }) {
  return (
    <header className="winner">
      <Portrait look={looksOf(view.players).get(id) ?? { kind: 'person', index: 0 }} />
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </header>
  );
}

/** Empat warna, disusun seperti di kartu Wild. */
function ColorPicker({ card, onPick, onCancel }: {
  card: Card;
  onPick: (color: Color) => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={say('Pick a color')} label={say`Pick a color for ${cardName(card)}`} color="wild" onClose={onCancel}>
      <div className="picker-colors">
        {FOUR_COLORS.map((color) => (
          <button key={color} className={`picker-color ${color}`} onClick={() => onPick(color)}>
            <ColorIcon color={color} /> {COLOR_NAMES[color]}
          </button>
        ))}
      </div>
    </Modal>
  );
}
