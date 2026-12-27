import { MAX_PLAYERS, MIN_PLAYERS } from '@uh-no/rules';
import type { RoomView } from '../shared/protocol.ts';

export function presentCount(view: RoomView): number {
  return view.players.filter((player) => player.connected).length;
}

/** Tombol host untuk ronde apa pun. `again` dipakai kalau yang dimulai bukan turnamen. */
export function StartButton({ view, onStart, again }: { view: RoomView; onStart: () => void; again?: string }) {
  const present = presentCount(view);
  const label =
    present < MIN_PLAYERS ? 'Tunggu teman masuk'
    : present > MAX_PLAYERS ? `Mulai turnamen dengan ${present} orang`
    : again ?? `Mulai dengan ${present} orang`;
  return <button className="button primary" onClick={onStart} disabled={present < MIN_PLAYERS}>{label}</button>;
}
