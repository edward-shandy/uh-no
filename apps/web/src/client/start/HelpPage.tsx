import help from './help.webp';
import { Rules } from './Rules.tsx';
import { Stage } from './Stage.tsx';
import { say } from '../i18n.ts';

export function HelpPage({ onPlay, onBack }: { onPlay: () => void; onBack: () => void }) {
  return (
    <Stage color="yellow" onBack={onBack}>
      <div className="lesson">
        <h1>{say('How to play')}</h1>
        <Rules />
        <button className="button play" onClick={onPlay}>{say('Try it against bots')}</button>
        <img src={help} alt="" />
      </div>
    </Stage>
  );
}
