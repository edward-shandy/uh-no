import type { BotLevel } from '@uh-no/rules';
import { useState, type CSSProperties } from 'react';
import { BOT_NAMES } from '../../shared/bot-names.ts';
import { botLook } from '../avatar/looks.ts';
import { Portrait } from '../avatar/Portrait.tsx';
import { BotPicker, savedBotLevel } from '../BotPicker.tsx';
import { BOT_LEVEL_TALK } from '../text.ts';
import { Stage } from './Stage.tsx';
import { say } from '../i18n.ts';

export function BotPage({ onStart, onBack }: { onStart: (bots: number, level: BotLevel) => void; onBack: () => void }) {
  const [bots, setBots] = useState(3);
  const [level, setLevel] = useState(savedBotLevel);
  return (
    <Stage color="green" onBack={onBack}>
      <div className="versus">
        <h1>{say('Play against bots')}</h1>
        <div className="lineup" style={{ '--bots': bots } as CSSProperties}>
          <p className="say" aria-live="polite">{BOT_LEVEL_TALK[level]}</p>
          <ul aria-label={say('Your opponents')}>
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
          <button className="button play" onClick={() => onStart(bots, level)}>{bots === 1 ? say('Start against 1 bot') : say`Start against ${bots} bots`}</button>
          <p className="hint">{say('Runs on your own device, with no internet and no turn timer.')}</p>
        </div>
      </div>
    </Stage>
  );
}
