import type { Color } from '@uh-no/rules';
import { useEffect, useRef, type ReactNode } from 'react';
import { COLOR_SHAPES } from '../cardArt.ts';
import { say } from '../i18n.ts';
import { UiIcon } from '../icons.tsx';

/** Kartu di atas halaman, dengan kepala berwarna. Escape, silang, dan sentuhan di luar kartu menutupnya. */
export function Modal({ title, label = title, color, onClose, children }: {
  title: string;
  /** Untuk screen reader, kalau judulnya kurang jelas. */
  label?: string;
  color: Color | 'wild';
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.open) return;
    dialog.showModal();
    // Browser menggulung ke tombol pertama. Di HP kecil, itu bisa ada di bawah layar.
    dialog.scrollTop = 0;
  }, []);
  return (
    <dialog ref={ref} className={`modal ${color}`} aria-label={label} onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
      <header className="modal-head">
        {color !== 'wild' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={COLOR_SHAPES[color]} /></svg>}
        <h2>{title}</h2>
        <button className="button tool" aria-label={say('Close')} onClick={() => ref.current!.close()}><UiIcon name="close" /></button>
      </header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
