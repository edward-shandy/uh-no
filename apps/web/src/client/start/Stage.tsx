import type { Color } from '@uh-no/rules';
import type { ReactNode } from 'react';
import { COLOR_SHAPES } from '../cardArt.ts';
import { UiIcon } from '../icons.tsx';
import { Menu } from '../menu/Menu.tsx';
import { say } from '../i18n.ts';

interface Props {
  color: Color;
  onBack?: () => void;
  /** Isi pojok kiri dan kanan atas, kalau bukan tombol kembali dan menu. */
  lead?: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
}

/** Satu layar penuh sebagai kartu: pinggir putih, warna, dan lambang warnanya. */
export function Stage({ color, onBack, lead, tools = <Menu />, children }: Props) {
  return (
    <main className={`stage ${color}`}>
      <svg className="stage-shape" viewBox="0 0 24 24" aria-hidden="true"><path d={COLOR_SHAPES[color]} /></svg>
      <header className="stage-bar">
        {lead ?? (onBack && <button className="button tool back" aria-label={say('Back')} onClick={onBack}><UiIcon name="back" /></button>)}
        <div className="stage-tools">{tools}</div>
      </header>
      {children}
    </main>
  );
}

/** Pemain yang bicara lewat balon ucapan. Isinya formulir atau pesan. */
export function Talk({ image, children }: { image: string; children: ReactNode }) {
  return (
    <div className="talk">
      <div className="say">{children}</div>
      <img className="talkers" src={image} alt="" />
    </div>
  );
}
