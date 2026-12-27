import { useState } from 'react';
import { NameForm } from '../NameForm.tsx';
import { saveSession } from '../session.ts';
import room from './room.webp';
import { Stage, Talk } from './Stage.tsx';

export function CreatePage({ onEnter, onBack }: { onEnter: (code: string) => void; onBack: () => void }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');

  async function create(name: string) {
    setState('busy');
    try {
      const response = await fetch('/api/rooms', { method: 'POST' });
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
        <h1>Bikin room</h1>
        <p>Kamu dapat link buat dibagikan. Teman tinggal buka, tanpa daftar.</p>
        <NameForm submitLabel="Bikin room baru" busy={state === 'busy'} onSubmit={create} />
        {state === 'failed' && <p role="alert">Room gagal dibuat. Cek koneksimu, atau main lawan bot dulu; itu tidak butuh internet.</p>}
      </Talk>
    </Stage>
  );
}
