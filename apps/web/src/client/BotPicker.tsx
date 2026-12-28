import { BOT_LEVELS, type BotLevel } from '@uh-no/rules';
import { MAX_BOTS } from '../shared/protocol.ts';
import { Segments } from './menu/Segments.tsx';
import { BOT_LEVEL_TEXT } from './text.ts';
import { say } from './i18n.ts';

const LEVEL_KEY = 'uh-no:bot-level';

export function savedBotLevel(): BotLevel {
  return BOT_LEVELS.find((level) => level === localStorage.getItem(LEVEL_KEY)) ?? 'normal';
}

export function BotPicker({ count, min = 0, level, onChange }: {
  count: number;
  min?: number;
  level: BotLevel;
  onChange: (count: number, level: BotLevel) => void;
}) {
  return (
    <div className="bots">
      <div className="stepper" role="group" aria-label={say('Number of bots')}>
        <span>{say('Bots')}</span>
        <button className="button" aria-label={say('Remove a bot')} disabled={count <= min} onClick={() => onChange(count - 1, level)}>−</button>
        <output aria-label={say('Number of bots')}>{count}</output>
        <button className="button" aria-label={say('Add a bot')} disabled={count >= MAX_BOTS} onClick={() => onChange(count + 1, level)}>+</button>
      </div>
      {count > 0 && (
        <Segments label={say('Bot level')} options={BOT_LEVELS} value={level} textOf={(option) => BOT_LEVEL_TEXT[option]} onChange={(next) => {
          localStorage.setItem(LEVEL_KEY, next);
          onChange(count, next);
        }} />
      )}
    </div>
  );
}
