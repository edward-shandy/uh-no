import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';
import { UiIcon } from '../icons.tsx';
import type { PlayerView } from '../../shared/protocol.ts';
import { VOICE_TEXT } from '../text.ts';
import { voiceSupported, type Voice, type VoiceSnapshot } from './voice.ts';

const SILENT: VoiceSnapshot = { state: 'off', linking: false, talking: new Set() };
const SnapshotContext = createContext(SILENT);

/** Membagikan keadaan obrolan suara tanpa menggambar ulang seluruh meja tiap ada yang bicara. */
export function VoiceProvider({ voice, children }: { voice: Voice | null; children: ReactNode }) {
  const snapshot = useSyncExternalStore(voice?.subscribe ?? subscribeNothing, voice?.getSnapshot ?? getSilent);
  return <SnapshotContext value={snapshot}>{children}</SnapshotContext>;
}
const subscribeNothing = () => () => {};
const getSilent = () => SILENT;

/** Tombol mikrofon. `wide` menambahkan tulisan, untuk lobi. */
export function VoiceButton({ voice, wide = false }: { voice: Voice | null; wide?: boolean }) {
  const { state, linking } = use(SnapshotContext);
  if (!voice || !voiceSupported()) return null;
  const { action, word } = VOICE_TEXT[linking ? 'connecting' : state];
  return (
    <button className={`button voice ${wide ? '' : 'tool'} ${linking ? 'connecting' : state}`}
      aria-label={VOICE_TEXT[state].action} title={action} onClick={() => voice.press()}>
      <UiIcon name={state === 'live' || state === 'connecting' ? 'mic' : 'micOff'} />
      {wide && <span>{word}</span>}
    </button>
  );
}

/** Untuk menu: keluar dari obrolan, karena tombol mikrofonnya hanya membisukan. */
export function LeaveVoiceButton({ voice }: { voice: Voice | null }) {
  const { state } = use(SnapshotContext);
  if (!voice || state === 'off') return null;
  return <button className="button" onClick={() => voice.leave()}>Keluar dari obrolan suara</button>;
}

/** Mikrofon kecil di sebelah nama yang ikut obrolan; menyala saat orangnya bicara. */
export function VoiceMark({ player }: { player: Pick<PlayerView, 'voice'> | undefined }) {
  const { talking } = use(SnapshotContext);
  if (player?.voice == null) return null;
  return (
    <span className={`voice-mark ${talking.has(player.voice) ? 'talking' : ''}`} role="img" aria-label="Ikut obrolan suara">
      <UiIcon name="mic" />
    </span>
  );
}
