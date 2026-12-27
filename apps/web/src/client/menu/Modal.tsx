import { useEffect, useRef, type ReactNode } from 'react';

/** Kotak di atas halaman. Escape dan sentuhan di luar kotak menutupnya. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.open) return;
    dialog.showModal();
    // Browser menggulung ke tombol pertama. Di HP kecil, itu bisa ada di bawah layar.
    dialog.scrollTop = 0;
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
      <div className="modal-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
