import { useState } from 'react';
import { NameForm } from '../NameForm.tsx';
import { saveSession } from '../session.ts';
import room from './room.webp';
import { Stage, Talk } from './Stage.tsx';
import { say } from '../i18n.ts';

export function CreatePage({ onEnter, onBack }: { onEnter: (code: string) => void; onBack: () => void }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed' | 'too-many'>('ready');

  async function create(name: string) {
    setState('busy');
    try {
      const response = await fetch('/api/rooms', { method: 'POST' });
      if (response.status === 429) return setState('too-many');
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const { code } = (await response.json()) as { code: string };
      saveSession(code, { name });
      onEnter(code);
    } catch {
      setState('failed');
    }
  }

  return (
    <Stage color="red" onBack={onBack}>
      <Talk image={room}>
        <h1>{say('Create a room')}</h1>
        <p>{say('You get a link to share. Friends just open it, no sign-up.')}</p>
        <NameForm submitLabel={say('Create new room')} busy={state === 'busy'} onSubmit={create} />
        {state === 'failed' && <p role="alert">{say('Couldn’t create the room. Check your connection, or play against bots, which needs no internet.')}</p>}
        {state === 'too-many' && <p role="alert">{say('Too many rooms were just created from your network. Try again in a minute.')}</p>}
      </Talk>
    </Stage>
  );
}
