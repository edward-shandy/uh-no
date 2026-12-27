import { useState } from 'react';
import { ROOM_CODE_PATTERN } from '../shared/protocol.ts';
import { CardFace } from './CardFace.tsx';
import { NameForm } from './NameForm.tsx';
import { saveSession } from './session.ts';

export function Home({ onEnter }: { onEnter: (code: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const joining = code !== '';

  async function submit(name: string) {
    if (joining) {
      if (!ROOM_CODE_PATTERN.test(code)) return;
      saveSession(code, { name });
      return onEnter(code);
    }
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/api/rooms', { method: 'POST' });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const created = (await response.json()) as { code: string };
      saveSession(created.code, { name });
      onEnter(created.code);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="hero" aria-hidden="true">
        <CardFace card={{ id: 0, kind: 'number', color: 'green', value: 7 }} />
        <CardFace card={{ id: 1, kind: 'draw2', color: 'red' }} />
        <CardFace card={{ id: 2, kind: 'skip', color: 'yellow' }} />
      </div>
      <h1 className="logo">Uh No!</h1>
      <p>Habiskan kartumu duluan, sebelum dapurnya meledak. Untuk 2–10 orang, masing-masing dari HP sendiri.</p>
      <NameForm submitLabel={joining ? 'Gabung' : 'Bikin room baru'} busy={busy} onSubmit={submit}>
        <label>
          Kode room <span className="hint">kosongkan kalau mau bikin baru</span>
          <input className="code-input" value={code} maxLength={4} pattern="[A-HJ-NP-Z]{4}"
            title="4 huruf, tanpa I dan O" autoComplete="off" autoCapitalize="characters" spellCheck={false}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
        </label>
      </NameForm>
      {failed && <p role="alert">Room gagal dibuat. Cek koneksimu, lalu coba lagi.</p>}
    </main>
  );
}
