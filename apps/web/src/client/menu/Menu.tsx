import type { Color } from '@uh-no/rules';
import { useState } from 'react';
import { GRADES, chooseGraphics, supports3D, useGraphics, type Graphics } from '../graphics.ts';
import { language, say } from '../i18n.ts';
import { UiIcon, type IconName } from '../icons.tsx';
import { LANGUAGES } from '../lang/languages.ts';
import { useMuted } from '../sound/player.ts';
import { showPulse, usePulse } from '../pulse/store.ts';
import { Rules } from '../start/Rules.tsx';
import { GRAPHICS_TEXT, INSTALL_STEPS } from '../text.ts';
import type { Voice } from '../voice/voice.ts';
import { useInVoice } from '../voice/VoiceControls.tsx';
import { LanguageModal } from './Language.tsx';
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

type Page = 'menu' | 'help' | 'install' | 'language';

/** Tombol menu beserta isinya: suara, bahasa, grafik, layar penuh, cara main, dan keluar. */
export function Menu(props: Props) {
  const [page, setPage] = useState<Page | null>(null);
  const close = () => setPage(null);
  return (
    <>
      <button className="button tool menu" aria-label={say('Menu')} onClick={() => setPage('menu')}>
        <svg className="icon" viewBox="0 0 24 24" fill="none" strokeWidth="3.6" strokeLinecap="round" aria-hidden="true">
          <path stroke="var(--red)" d="M4 5.5h16" /><path stroke="var(--yellow)" d="M4 12h16" /><path stroke="var(--blue)" d="M4 18.5h16" />
        </svg>
      </button>
      {page === 'menu' && <MenuBody {...props} onClose={close} onOpen={setPage} />}
      {page === 'help' && (
        <Modal key="help" title={say('How to play')} color="yellow" onClose={close}>
          <Rules />
          <button className="button play" onClick={close}>{say('Ready to play')}</button>
        </Modal>
      )}
      {page === 'language' && <LanguageModal key="language" onClose={close} />}
      {page === 'install' && (
        <Modal key="install" title={say('Add to home screen')} color="green" onClose={close}>
          <ol className="steps">{INSTALL_STEPS[isApple() ? 'apple' : 'other'].map((line) => <li key={line}>{line}</li>)}</ol>
          <p>{say('After that the game opens without the address bar, and you can play bots with no internet.')}</p>
          <button className="button play" onClick={close}>{say('Got it')}</button>
        </Modal>
      )}
    </>
  );
}

function MenuBody({ auto, voice = null, onRestart, onLeave, onClose, onOpen }: Props & { onClose: () => void; onOpen: (page: Page) => void }) {
  const [muted, setMuted] = useMuted();
  const { choice, grade } = useGraphics();
  const { on: pulseOn } = usePulse();
  const { isFull, canFill, canInstall } = useScreen();
  const inVoice = useInVoice();
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <Modal title={say('Menu')} color="blue" onClose={onClose}>
      <Switch icon={muted ? 'soundOff' : 'sound'} color="red" label={say('Sound')} on={!muted} onChange={(on) => setMuted(!on)} />
      {auto && <Switch icon="robot" color="blue" label={say('Autoplay')} hint={say('A bot plays for you.')} on={auto.on} onChange={auto.set} />}
      <Switch icon="signal" color="blue" label={say('Signal & FPS')} on={pulseOn} onChange={showPulse} />
      <button className="row" onClick={() => onOpen('language')}>
        <span className="row-icon green"><UiIcon name="globe" /></span>
        <span className="row-label">{say('Language')}</span>
        <span className="row-value">{LANGUAGES[language()]}</span>
        <UiIcon name="chevron" />
      </button>
      {supports3D() && (
        <div className="row tall">
          <span className="row-icon yellow"><UiIcon name="monitor" /></span>
          <Segments label={say('Table graphics')} options={GRAPHICS} value={choice} textOf={(option) => GRAPHICS_TEXT[option]} onChange={chooseGraphics} />
          {choice === 'auto' && <p className="hint">{say`Now using ${GRAPHICS_TEXT[grade]}. It drops by itself if your device struggles.`}</p>}
        </div>
      )}
      <div className="tiles">
        <Tile icon="help" label={say('How to play')} onClick={() => onOpen('help')} />
        {canFill && <Tile icon={isFull ? 'shrink' : 'expand'} label={isFull ? say('Exit full screen') : say('Full screen')} onClick={then(toggleFull)} />}
        {canInstall && <Tile icon="install" label={say('Add to home screen')} onClick={async () => ((await install()) ? onClose() : onOpen('install'))} />}
        {voice && inVoice && <Tile icon="micOff" label={say('Leave voice chat')} onClick={() => voice.leave()} />}
        {onRestart && <Tile icon="restart" label={say('Start over')} onClick={then(onRestart)} />}
        {onLeave && <Tile icon="home" label={say('Back to start')} onClick={then(onLeave)} />}
      </div>
    </Modal>
  );
}

function Switch({ icon, color, label, hint, on, onChange }: {
  icon: IconName;
  color: Color;
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="row">
      <span className={`row-icon ${color}`}><UiIcon name={icon} /></span>
      <span className="row-label">{label}{hint && <span className="hint">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function Tile({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return <button className="button tile" onClick={onClick}><UiIcon name={icon} /> {label}</button>;
}
