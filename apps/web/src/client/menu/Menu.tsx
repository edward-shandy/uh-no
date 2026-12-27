import { useState } from 'react';
import { GRADES, chooseGraphics, supports3D, useGraphics, type Graphics } from '../graphics.ts';
import { UiIcon } from '../icons.tsx';
import { useMuted } from '../sound/player.ts';
import { GRAPHICS_TEXT, HELP_TEXT, INSTALL_STEPS } from '../text.ts';
import type { Voice } from '../voice/voice.ts';
import { LeaveVoiceButton } from '../voice/VoiceControls.tsx';
import { Modal } from './Modal.tsx';
import { Segments } from './Segments.tsx';
import { install, isApple, toggleFull, useScreen } from './screen.ts';

const GRAPHICS: readonly Graphics[] = ['auto', ...GRADES];

interface Props {
  /** Main otomatis; hanya ada selama ikut main. */
  auto?: { on: boolean; set: (on: boolean) => void } | undefined;
  voice?: Voice | null;
  onRestart?: (() => void) | undefined;
  onLeave?: (() => void) | undefined;
}

/** Tombol menu beserta isinya: suara, grafik, layar penuh, cara main, dan keluar. */
export function Menu(props: Props) {
  const [page, setPage] = useState<'menu' | 'help' | 'install' | null>(null);
  const close = () => setPage(null);
  return (
    <>
      <button className="button tool" aria-label="Menu" onClick={() => setPage('menu')}><UiIcon name="menu" /></button>
      {page === 'menu' && <MenuBody {...props} onClose={close} onHelp={() => setPage('help')} onInstallHelp={() => setPage('install')} />}
      {page === 'help' && (
        <Modal key="help" title="Cara main" onClose={close}>
          <ul className="help">{HELP_TEXT.map((line) => <li key={line}>{line}</li>)}</ul>
          <button className="button primary" onClick={close}>Siap main</button>
        </Modal>
      )}
      {page === 'install' && (
        <Modal key="install" title="Pasang di layar utama" onClose={close}>
          <ol className="help">{INSTALL_STEPS[isApple() ? 'apple' : 'other'].map((line) => <li key={line}>{line}</li>)}</ol>
          <p>Setelah itu game terbuka tanpa bilah alamat, dan bisa main lawan bot tanpa internet.</p>
          <button className="button primary" onClick={close}>Mengerti</button>
        </Modal>
      )}
    </>
  );
}

function MenuBody({ auto, voice = null, onRestart, onLeave, onClose, onHelp, onInstallHelp }: Props & {
  onClose: () => void;
  onHelp: () => void;
  onInstallHelp: () => void;
}) {
  const [muted, setMuted] = useMuted();
  const { choice, grade } = useGraphics();
  const { isFull, canFill, canInstall } = useScreen();
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <Modal title="Menu" onClose={onClose}>
      <Switch label="Suara" on={!muted} onChange={(on) => setMuted(!on)} />
      {auto && <Switch label="Main otomatis" hint="Bot yang jalan buat kamu." on={auto.on} onChange={auto.set} />}
      {supports3D() && (
        <Segments label="Grafik meja" options={GRAPHICS} value={choice} textOf={(option) => GRAPHICS_TEXT[option]} onChange={chooseGraphics} />
      )}
      {supports3D() && choice === 'auto' && <p className="hint">Sekarang memakai {GRAPHICS_TEXT[grade]}. Turun sendiri kalau perangkatmu tersendat.</p>}
      <button className="button" onClick={onHelp}>Cara main</button>
      {canFill && <button className="button" onClick={then(toggleFull)}>{isFull ? 'Keluar dari layar penuh' : 'Layar penuh'}</button>}
      {canInstall && (
        <button className="button" onClick={async () => ((await install()) ? onClose() : onInstallHelp())}>Pasang di layar utama</button>
      )}
      <LeaveVoiceButton voice={voice} />
      {onRestart && <button className="button" onClick={then(onRestart)}>Ulang dari awal</button>}
      {onLeave && <button className="button" onClick={then(onLeave)}>Ke halaman awal</button>}
      <button className="button primary" onClick={onClose}>Tutup</button>
    </Modal>
  );
}

function Switch({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch">
      <span>{label}{hint && <span className="hint">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
