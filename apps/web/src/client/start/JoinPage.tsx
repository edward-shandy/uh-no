import { useState } from 'react';
import { ROOM_CODE_PATTERN } from '../../shared/protocol.ts';
import { NameForm } from '../NameForm.tsx';
import { saveSession } from '../session.ts';
import { CodeCards } from './CodeCards.tsx';
import join from './join.webp';
import { Stage, Talk } from './Stage.tsx';
import { say } from '../i18n.ts';

/** `code` sudah terisi kalau datang dari link; kalau tidak, diketik dulu. */
export function JoinPage({ code: invited = '', onEnter, onBack }: { code?: string; onEnter: (code: string) => void; onBack: () => void }) {
  const [code, setCode] = useState(invited);
  return (
    <Stage color="blue" onBack={onBack}>
      <Talk image={join}>
        <h1>{invited ? say`Join room ${invited}` : say('Join')}</h1>
        <p>{invited ? say('Your friends are waiting at the table.') : say('Ask your friend for the 4-letter code.')}</p>
        <NameForm submitLabel={say('Join')} onSubmit={(name) => {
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
      {say('Room code')}
      <span className="code-input">
        <CodeCards code={value} />
        <input value={value} maxLength={4} pattern="[A-HJ-NP-Z]{4}" required title={say('4 letters, without I and O')}
          autoComplete="off" autoCapitalize="characters" spellCheck={false}
          onChange={(event) => onChange(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
      </span>
    </label>
  );
}
