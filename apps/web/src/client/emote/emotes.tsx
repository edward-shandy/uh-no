import { createContext, use, useEffect, useRef, useState } from 'react';
import { EMOTE_GAP_MS, EMOTE_KINDS, type EmoteKind } from '../../shared/protocol.ts';
import { UiIcon } from '../icons.tsx';
import { EMOTE_TEXT } from '../text.ts';
import { say } from '../i18n.ts';

/** Reaksi yang sedang tampil, per pemain. `id` membedakan reaksi yang sama dua kali berturut-turut. */
export type Emotes = Readonly<Record<string, { id: number; kind: EmoteKind }>>;

export const EmoteContext = createContext<Emotes>({});

export function EmoteBubble({ playerId }: { playerId: string }) {
  const emote = use(EmoteContext)[playerId];
  if (!emote) return null;
  const { symbol, label } = EMOTE_TEXT[emote.kind];
  return <span key={emote.id} className="emote" role="img" aria-label={label}>{symbol}</span>;
}

export function EmoteButton({ onEmote }: { onEmote: (kind: EmoteKind) => void }) {
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const outside = event.type === 'pointerdown' && !ref.current?.contains(event.target as Node);
      if (outside || (event as KeyboardEvent).key === 'Escape') setOpen(false);
    };
    addEventListener('pointerdown', close);
    addEventListener('keydown', close);
    return () => {
      removeEventListener('pointerdown', close);
      removeEventListener('keydown', close);
    };
  }, [open]);

  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), EMOTE_GAP_MS);
    return () => clearTimeout(timer);
  }, [resting]);

  return (
    <div className="emote-picker" ref={ref}>
      <button className="button tool" aria-label={say('Send a reaction')} aria-expanded={open} disabled={resting} onClick={() => setOpen(!open)}>
        <UiIcon name="smile" />
      </button>
      {open && (
        <div className="emote-choices" role="group" aria-label={say('Reactions')}>
          {EMOTE_KINDS.map((kind) => (
            <button key={kind} aria-label={EMOTE_TEXT[kind].label} onClick={() => {
              onEmote(kind);
              setOpen(false);
              setResting(true);
            }}>{EMOTE_TEXT[kind].symbol}</button>
          ))}
        </div>
      )}
    </div>
  );
}
