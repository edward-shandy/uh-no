import { useState } from 'react';
import { language, say, setLanguage } from '../i18n.ts';
import { UiIcon } from '../icons.tsx';
import { LANGUAGES, type Language } from '../lang/languages.ts';
import { Modal } from './Modal.tsx';

/** Huruf dari tiap bahasa. Bahasa tidak punya bendera: bahasa Spanyol saja dipakai di dua puluh negara. */
const BADGES: Record<Language, string> = { en: 'En', id: 'Id', es: 'Es', ja: 'あ', zh: '文' };

/** Tombol di halaman depan, supaya yang belum paham bahasanya pun langsung menemukannya. */
export function LanguageButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="button tool language" aria-label={`${say('Language')}: ${LANGUAGES[language()]}`} onClick={() => setOpen(true)}>
        <UiIcon name="globe" /> {BADGES[language()]}
      </button>
      {open && <LanguageModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** Tiap bahasa ditulis dengan namanya sendiri. */
export function LanguageModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={say('Language')} color="green" onClose={onClose}>
      <ul className="languages">
        {(Object.keys(LANGUAGES) as Language[]).map((code) => (
          <li key={code}>
            <button className="row" lang={code} aria-pressed={code === language()} onClick={() => (code === language() ? onClose() : setLanguage(code))}>
              <span className="row-icon">{BADGES[code]}</span>
              <span className="row-label">{LANGUAGES[code]}</span>
              {code === language() && <UiIcon name="check" />}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
