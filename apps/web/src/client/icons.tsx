import type { Color } from '@uh-no/rules';
import { COLOR_SHAPES } from './cardArt.ts';

const UI_PATHS = {
  smile: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.1M15 9.5v.1'],
  mic: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4'],
  micOff: ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M6 11a6 6 0 0 0 12 0M12 17v4', 'M4 4l16 16'],
  back: ['M19 12H5M11 5.5 4.5 12l6.5 6.5'],
  close: ['M6 6l12 12M18 6 6 18'],
  chevron: ['M9 5.5 15.5 12 9 18.5'],
  sound: ['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z', 'M15.5 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12'],
  soundOff: ['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z', 'M16 9.5l5 5M21 9.5l-5 5'],
  signal: ['M5 19v-3M12 19v-8M19 19V5'],
  robot: ['M5 9h14v10H5Z', 'M12 9V5M12 4.5v.1M9.5 13v1.5M14.5 13v1.5M2.5 13v2M21.5 13v2'],
  globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'],
  monitor: ['M3 5h18v11H3Z', 'M9 20h6M12 16v4'],
  help: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.1'],
  expand: ['M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5'],
  shrink: ['M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5'],
  install: ['M12 4v10M7.5 10 12 14.5 16.5 10', 'M5 17v3h14v-3'],
  restart: ['M5 12a7 7 0 1 0 2.2-5.1M5 4v4.5h4.5'],
  home: ['M4 11.5 12 4.5l8 7', 'M6.5 10v9.5h11V10'],
  share: ['M12 15V4M7.5 8 12 3.5 16.5 8', 'M5 13v6h14v-6'],
  copy: ['M9 9h11v11H9Z', 'M5 15H4V4h11v1'],
  check: ['M5 12.5 10 17.5 19.5 7'],
};

export type IconName = keyof typeof UI_PATHS;

/** Garis ikon dalam kotak 24×24. */
export function UiIcon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {UI_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export function ColorIcon({ color }: { color: Color }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={COLOR_SHAPES[color]} /></svg>;
}
