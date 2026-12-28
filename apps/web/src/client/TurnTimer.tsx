import { useEffect } from 'react';
import { TURN_MS } from '../shared/protocol.ts';
import { play } from './sound/player.ts';
import { useNow } from './useNow.ts';
import { say } from './i18n.ts';

const URGENT_MS = 5000;

export function TurnTimer({ endsAt, audible }: { endsAt: number; audible: boolean }) {
  const now = useNow(250);
  // `now` bisa sedikit tertinggal dari pesan yang baru datang.
  const left = Math.min(Math.max(endsAt - now, 0), TURN_MS);
  const seconds = Math.ceil(left / 1000);
  const ticking = audible && left > 0 && left <= URGENT_MS;
  useEffect(() => {
    if (ticking) play('tick');
  }, [ticking, seconds]);
  return (
    <div className={`timer ${left <= URGENT_MS ? 'urgent' : ''}`} role="timer" aria-label={say('Time left this turn')}>
      <span className="timer-track"><span className="timer-bar" style={{ scale: `${left / TURN_MS} 1` }} /></span>
      <span className="timer-seconds">{seconds}</span>
    </div>
  );
}

/** Hitung mundur menit:detik, misalnya batas satu ronde turnamen. */
export function Countdown({ endsAt }: { endsAt: number }) {
  const seconds = Math.max(0, Math.ceil((endsAt - useNow(250)) / 1000));
  return <span className="countdown">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>;
}
