import { useState, type ReactNode } from 'react';
import { MAX_NAME_LENGTH, cleanName } from '../shared/protocol.ts';
import { lastName } from './session.ts';

interface Props {
  submitLabel: string;
  busy?: boolean;
  onSubmit: (name: string) => void;
  children?: ReactNode;
}

export function NameForm({ submitLabel, busy = false, onSubmit, children }: Props) {
  const [name, setName] = useState(lastName);
  const cleaned = cleanName(name);
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (cleaned) onSubmit(cleaned);
      }}
    >
      <label>
        Namamu
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname" required />
      </label>
      {children}
      <button className="button primary" disabled={busy || !cleaned}>{submitLabel}</button>
    </form>
  );
}
