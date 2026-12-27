import { useState } from 'react';
import { ROOM_CODE_PATTERN } from '../../shared/protocol.ts';
import { NameForm } from '../NameForm.tsx';
import { saveSession } from '../session.ts';
import { CodeCards } from './CodeCards.tsx';
import join from './join.webp';
import { Stage, Talk } from './Stage.tsx';

/** `code` sudah terisi kalau datang dari link; kalau tidak, diketik dulu. */
export function JoinPage({ code: invited = '', onEnter, onBack }: { code?: string; onEnter: (code: string) => void; onBack: () => void }) {
  const [code, setCode] = useState(invited);
  return (
    <Stage color="blue" onBack={onBack}>
      <Talk image={join}>
        <h1>{invited ? `Gabung ke room ${invited}` : 'Gabung'}</h1>
        <p>{invited ? 'Temanmu sudah menunggu di meja.' : 'Minta kode 4 huruf dari temanmu.'}</p>
        <NameForm submitLabel="Gabung" onSubmit={(name) => {
          if (!ROOM_CODE_PATTERN.test(code)) return;
          saveSession(code, { name });
          onEnter(code);
        }}>
          {!invited && <CodeInput value={code} onChange={setCode} />}
        </NameForm>
      </Talk>
    </Stage>
  );
}

/** Kolom biasa yang hurufnya tampil sebagai empat kartu. */
function CodeInput({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <label>
      Kode room
      <span className="code-input">
        <CodeCards code={value} />
        <input value={value} maxLength={4} pattern="[A-HJ-NP-Z]{4}" required title="4 huruf, tanpa I dan O"
          autoComplete="off" autoCapitalize="characters" spellCheck={false}
          onChange={(event) => onChange(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
      </span>
    </label>
  );
}
