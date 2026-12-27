import { BOT_LEVELS, type BotLevel } from '@uh-no/rules';
import { MAX_BOTS } from '../shared/protocol.ts';
import { Segments } from './menu/Segments.tsx';
import { BOT_LEVEL_TEXT } from './text.ts';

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
      <div className="stepper" role="group" aria-label="Jumlah bot">
        <span>Bot</span>
        <button className="button" aria-label="Kurangi bot" disabled={count <= min} onClick={() => onChange(count - 1, level)}>−</button>
        <output aria-label="Jumlah bot">{count}</output>
        <button className="button" aria-label="Tambah bot" disabled={count >= MAX_BOTS} onClick={() => onChange(count + 1, level)}>+</button>
      </div>
      {count > 0 && (
        <Segments label="Tingkat bot" options={BOT_LEVELS} value={level} textOf={(option) => BOT_LEVEL_TEXT[option]} onChange={(next) => {
          localStorage.setItem(LEVEL_KEY, next);
          onChange(count, next);
        }} />
      )}
    </div>
  );
}
