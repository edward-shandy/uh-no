import { useState, type ReactNode } from 'react';
import { MAX_NAME_LENGTH, cleanName } from '../shared/protocol.ts';
import { lastName } from './session.ts';
import { say } from './i18n.ts';

interface Props {
  submitLabel: string;
  busy?: boolean;
  onSubmit: (name: string) => void;
  /** Kolom lain, di atas nama. */
  children?: ReactNode;
}

export function NameForm({ submitLabel, busy = false, onSubmit, children }: Props) {
  const [name, setName] = useState(lastName);
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const cleaned = cleanName(name);
        if (cleaned) onSubmit(cleaned);
      }}
    >
      {children}
      <label>
        {say('Your name')}
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname" required pattern=".*\S.*" title={say('Enter your name first')} />
      </label>
      <button className="button play" disabled={busy}>{submitLabel}</button>
    </form>
  );
}
