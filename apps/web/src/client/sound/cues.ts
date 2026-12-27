import { ADVANCE_PER_TABLE } from '@uh-no/rules';
import type { HeckleKind, RoomEvent, RoomView } from '../../shared/protocol.ts';

export type SoundName =
  | 'start' | 'turn' | 'tick' | 'play' | 'jumpIn' | 'draw' | 'penalty' | 'ready' | 'caught' | 'timeout' | 'win' | 'over'
  | HeckleKind;

const EVENT_SOUNDS: Record<RoomEvent['kind'], SoundName | null> = {
  start: 'start', play: 'play', draw: 'draw', pass: null, ready: 'ready', catch: 'caught', timeout: 'timeout',
};

/** Suara untuk perubahan dari satu tampilan ke tampilan berikutnya, dari sudut pandang penerimanya. */
export function soundCues(before: RoomView | null, after: RoomView): SoundName[] {
  // Baru membuka halaman: tidak ada yang "baru saja" terjadi.
  if (!before) return [];
  const cues: SoundName[] = [];

  const { event, game, youId } = after;
  if (event && event.seq !== before.event?.seq) {
    const sound = event.jumpIn ? 'jumpIn' : EVENT_SOUNDS[event.kind];
    if (sound) cues.push(sound);
    if (event.kind === 'play' && event.drew.some(({ playerId }) => playerId === youId)) cues.push('penalty');
  }

  if (game?.result) {
    if (!before.game?.result) cues.push(isGoodResult(after) ? 'win' : 'over');
  } else if (game?.turnId === youId && (before.game?.turnId !== youId || before.game.result)) {
    cues.push('turn');
  }
  return cues;
}

/** Menang, atau lolos ke final. */
function isGoodResult({ game, tournament, youId }: RoomView): boolean {
  if (game!.result!.winnerId === youId) return true;
  if (tournament?.stage !== 'heats' || tournament.yourTable === null) return false;
  const rank = tournament.tables[tournament.yourTable]!.standings.findIndex(({ id }) => id === youId);
  return rank < ADVANCE_PER_TABLE;
}
