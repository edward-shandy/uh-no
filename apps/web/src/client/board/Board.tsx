import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import { Board2D } from './Board2D.tsx';
import { SoundButton } from '../sound/SoundButton.tsx';
import type { BoardProps } from './OpponentTag.tsx';

type Mode = '2d' | '3d';
const MODE_KEY = 'uh-no:board';

/** Three.js cukup besar, jadi baru diunduh saat mejanya dibuka. */
const Board3D = lazy(async () => {
  const [{ Board3D }, { loadCardFont }] = await Promise.all([import('./Board3D.tsx'), import('./cardTexture.ts')]);
  await loadCardFont();
  return { default: Board3D };
});

const supports3D = (() => {
  let answer: boolean | undefined;
  return () => (answer ??= document.createElement('canvas').getContext('webgl2') !== null);
})();

/** `children` ditampilkan di atas meja, di mode apa pun. */
export function Board({ children, ...props }: BoardProps & { children: ReactNode }) {
  const [chosen, setChosen] = useState(() => localStorage.getItem(MODE_KEY) as Mode | null);
  const [reason, setReason] = useState<string | null>(null);
  const can3D = supports3D();
  const mode = can3D ? chosen ?? '3d' : '2d';
  function choose(next: Mode, why: string | null) {
    localStorage.setItem(MODE_KEY, next);
    setChosen(next);
    setReason(why);
  }
  const flat = <Board2D {...props} />;

  return (
    <div className="board">
      <div className="tools">
        <SoundButton />
        {can3D && (
          <button className="button tool" onClick={() => choose(mode === '3d' ? '2d' : '3d', null)}>
            Mode {mode === '3d' ? '2D' : '3D'}
          </button>
        )}
      </div>
      {reason && <p className="hint" role="status">{reason}</p>}
      {mode === '2d' ? flat : (
        <FallbackOnError key={mode} fallback={flat}>
          <Suspense fallback={flat}>
            <Board3D {...props} onSlow={() => {
              // Yang sengaja memilih 3D tidak dipindahkan.
              if (chosen === null) choose('2d', 'Animasi 3D tersendat di perangkat ini, jadi dipindah ke 2D.');
            }} />
          </Suspense>
        </FallbackOnError>
      )}
      {children}
    </div>
  );
}

/** Gagal mengunduh atau menjalankan 3D tidak boleh menghentikan game. */
class FallbackOnError extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
