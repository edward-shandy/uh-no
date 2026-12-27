import { MAX_PLAYERS, MIN_PLAYERS } from '@uh-no/rules';
import { seatedBots, type RoomView } from '../shared/protocol.ts';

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
    !ready ? 'Tunggu teman masuk'
    : people > MAX_PLAYERS ? `Mulai turnamen dengan ${people} orang`
    : again ?? `Mulai dengan ${people} orang${bots > 0 ? ` dan ${bots} bot` : ''}`;
  return <button className="button primary" onClick={onStart} disabled={!ready}>{label}</button>;
}
