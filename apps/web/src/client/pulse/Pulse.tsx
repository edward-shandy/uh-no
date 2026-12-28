import { say } from '../i18n.ts';
import { fpsHealth, pingHealth, usePulse } from './store.ts';

const BARS = [6, 11, 16];

/** Penunjuk kecil di pojok meja. `online`: main lewat server, jadi sinyalnya ikut ditampilkan. */
export function Pulse({ online }: { online: boolean }) {
  const { on, fps, ping } = usePulse();
  if (!on || (!online && fps === null)) return null;
  return (
    <div className="pulse">
      {online && (
        <span className={ping === null ? 'poor lost' : pingHealth(ping)}>
          <svg viewBox="0 0 18 16" aria-hidden="true">
            {BARS.map((height, i) => <rect key={height} x={i * 6.5} y={16 - height} width="4.5" height={height} rx="1.5" />)}
          </svg>
          <span className="sr-only">{say('Signal')}</span> {ping === null ? '–' : `${ping} ms`}
        </span>
      )}
      {fps !== null && <span className={fpsHealth(fps)}>{fps} FPS</span>}
    </div>
  );
}
