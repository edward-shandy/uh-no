import { Component, Suspense, lazy, type ReactNode } from 'react';
import { Board2D } from './Board2D.tsx';
import { supports3D, useGraphics } from '../graphics.ts';
import type { BoardProps } from './OpponentTag.tsx';
import { say } from '../i18n.ts';

/** Three.js cukup besar, jadi baru diunduh saat mejanya dibuka. */
const Board3D = lazy(async () => {
  const [{ Board3D }, { loadTextures }, { loadRoom }] = await Promise.all([import('./Board3D.tsx'), import('./cardTexture.ts'), import('./room.ts')]);
  await Promise.all([loadTextures(), loadRoom()]);
  return { default: Board3D };
});

/** `children` ditampilkan di atas meja, di mode apa pun. */
export function Board({ children, tools, ...props }: BoardProps & { children: ReactNode; tools: ReactNode }) {
  const { grade, droppedTo2D } = useGraphics();
  const flat = <Board2D {...props} />;
  return (
    <div className="board">
      <div className="tools">{tools}</div>
      {droppedTo2D && <p className="hint" role="status">{say('3D is too slow on this device, so the table is now 2D.')}</p>}
      {grade === '2d' || !supports3D() ? flat : (
        <FallbackOnError fallback={flat}>
          <Suspense fallback={flat}><Board3D {...props} grade={grade} /></Suspense>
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
