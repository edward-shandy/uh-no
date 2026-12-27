import help from './help.webp';
import { Rules } from './Rules.tsx';
import { Stage } from './Stage.tsx';

export function HelpPage({ onPlay, onBack }: { onPlay: () => void; onBack: () => void }) {
  return (
    <Stage color="yellow" onBack={onBack}>
      <div className="lesson">
        <h1>Cara main</h1>
        <Rules />
        <button className="button play" onClick={onPlay}>Coba lawan bot</button>
        <img src={help} alt="" />
      </div>
    </Stage>
  );
}
