import type { Color } from '@uh-no/rules';
import { useEffect, useState } from 'react';
import { BUBBLE } from '../cardArt.ts';
import { hasLocalGame } from '../local/useLocalRoom.ts';
import { Menu } from '../menu/Menu.tsx';
import bot from './bot.webp';
import help from './help.webp';
import join from './join.webp';
import { PATHS } from './paths.ts';
import room from './room.webp';
import { say } from '../i18n.ts';
import { LanguageButton } from '../menu/Language.tsx';

interface Door {
  color: Color;
  path: string;
  title: string;
  text: string;
  image: string;
}

const OPEN_MS = 340;

/** Kartu Wild sebesar layar: empat warna, dan warna yang dipilih membuka halamannya. */
export function Home({ onOpen }: { onOpen: (path: string) => void }) {
  const [unfinished] = useState(hasLocalGame);
  const [opening, setOpening] = useState<Door | null>(null);
  useEffect(() => {
    if (!opening) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => onOpen(opening.path), still ? 0 : OPEN_MS);
    return () => clearTimeout(timer);
  }, [opening, onOpen]);

  // Urutannya sama dengan warna di kartu Wild.
  const doors: Door[] = [
    { color: 'red', path: PATHS.create, title: say('Create a room'), text: say('For 2 to 20 people'), image: room },
    { color: 'blue', path: PATHS.join, title: say('Join'), text: say('Your friend has a room'), image: join },
    { color: 'green', path: PATHS.bots, title: say('Play bots'), text: unfinished ? say('Continue your last game') : say('Solo, no internet needed'), image: bot },
    { color: 'yellow', path: PATHS.help, title: say('How to play'), text: say('Learn it in a minute'), image: help },
  ];
  return (
    <main className={`home ${opening ? `opening to-${opening.color}` : ''}`}>
      <h1 className="home-logo">
        <svg viewBox="0 0 100 102" role="img" aria-label="Uh No!">
          <path d={BUBBLE} />
          <text x="50" y="51" fontSize="28.5">Uh No<tspan>!</tspan></text>
        </svg>
        <span>{say('Be first to run out of cards')}</span>
      </h1>
      <nav aria-label={say('Main menu')}>
        {doors.map((door) => (
          <button key={door.color} className={`door ${door.color}`} disabled={opening !== null} onClick={() => setOpening(door)}>
            <span className="door-label"><strong>{door.title}</strong> <span>{door.text}</span></span>
            <img src={door.image} alt="" />
          </button>
        ))}
      </nav>
      <div className="home-tools"><LanguageButton /><Menu /></div>
    </main>
  );
}
