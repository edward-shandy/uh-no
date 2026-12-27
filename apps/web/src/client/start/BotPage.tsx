import type { BotLevel } from '@uh-no/rules';
import { useState, type CSSProperties } from 'react';
import { BOT_NAMES } from '../../shared/bot-names.ts';
import { botLook } from '../avatar/looks.ts';
import { Portrait } from '../avatar/Portrait.tsx';
import { BotPicker, savedBotLevel } from '../BotPicker.tsx';
import { BOT_LEVEL_TALK } from '../text.ts';
import { Stage } from './Stage.tsx';

export function BotPage({ onStart, onBack }: { onStart: (bots: number, level: BotLevel) => void; onBack: () => void }) {
  const [bots, setBots] = useState(3);
  const [level, setLevel] = useState(savedBotLevel);
  return (
    <Stage color="green" onBack={onBack}>
      <div className="versus">
        <h1>Main lawan bot</h1>
        <div className="lineup" style={{ '--bots': bots } as CSSProperties}>
          <p className="say" aria-live="polite">{BOT_LEVEL_TALK[level]}</p>
          <ul aria-label="Lawanmu">
            {BOT_NAMES.slice(0, bots).map((name, i) => (
              <li key={name}><Portrait look={botLook(i)} /><span>{name}</span></li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <BotPicker count={bots} min={1} level={level} onChange={(count, next) => {
            setBots(count);
            setLevel(next);
          }} />
          <button className="button play" onClick={() => onStart(bots, level)}>Mulai lawan {bots} bot</button>
          <p className="hint">Jalan di perangkatmu sendiri, tanpa internet dan tanpa batas waktu giliran.</p>
        </div>
      </div>
    </Stage>
  );
}
