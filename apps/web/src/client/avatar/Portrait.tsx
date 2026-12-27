import type { CSSProperties } from 'react';
import bots from './bots.webp';
import type { Look } from './looks.ts';
import people from './people.webp';

/** Gambar setengah badan, sama dengan bonekanya di meja 3D. Tiap file berisi sepuluh rupa yang berjajar. */
export function Portrait({ look: { kind, index } }: { look: Look }) {
  return (
    <span className="portrait" aria-hidden="true"
      style={{ backgroundImage: `url(${kind === 'bot' ? bots : people})`, '--place': index } as CSSProperties} />
  );
}
