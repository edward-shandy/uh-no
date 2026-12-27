import type { Color } from '@uh-no/rules';
import { COLOR_SHAPES } from './cardArt.ts';

const UI_PATHS = {
  menu: ['M4 7h16M4 12h16M4 17h16'],
  smile: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.1M15 9.5v.1'],
  mic: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4'],
  micOff: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4', 'M4 4l16 16'],
  back: ['M19 12H5M11 5.5 4.5 12l6.5 6.5'],
  share: ['M12 15V4M7.5 8 12 3.5 16.5 8', 'M5 13v6h14v-6'],
  copy: ['M9 9h11v11H9Z', 'M5 15H4V4h11v1'],
  check: ['M5 12.5 10 17.5 19.5 7'],
};

/** Garis ikon dalam kotak 24×24. */
export function UiIcon({ name }: { name: keyof typeof UI_PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {UI_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export function ColorIcon({ color }: { color: Color }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={COLOR_SHAPES[color]} /></svg>;
}
