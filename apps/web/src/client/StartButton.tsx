import { MAX_PLAYERS, MIN_PLAYERS } from '@uh-no/rules';
import { seatedBots, type RoomView } from '../shared/protocol.ts';
import { say } from './i18n.ts';

/** Yang akan ikut ronde berikutnya. */
export function seatCounts(view: RoomView): { people: number; bots: number } {
  const people = view.players.filter((player) => player.connected && player.bot === null).length;
  return { people, bots: seatedBots(people, view.players.filter((player) => player.bot !== null).length) };
}

/** Tombol host untuk ronde apa pun. `again` dipakai kalau yang dimulai bukan turnamen. */
export function StartButton({ view, onStart, again }: { view: RoomView; onStart: () => void; again?: string }) {
  const { people, bots } = seatCounts(view);
  const ready = people + bots >= MIN_PLAYERS;
  const label =
    !ready ? say('Waiting for friends')
    : people > MAX_PLAYERS ? say`Start a tournament with ${people} players`
    : again ?? (
      bots === 0 ? say`Start with ${people} players`
      : people === 1 ? (bots === 1 ? say('Start against 1 bot') : say`Start against ${bots} bots`)
      : bots === 1 ? say`Start with ${people} players and 1 bot`
      : say`Start with ${people} players and ${bots} bots`
    );
  return <button className="button play" onClick={onStart} disabled={!ready}>{label}</button>;
}
