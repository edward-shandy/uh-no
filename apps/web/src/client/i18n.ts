import { LANGUAGES, type Dictionary, type Language } from './lang/languages.ts';

/**
 * Bahasa game. Tiap teks ditulis dalam bahasa Inggris di tempat pemakaiannya, di dalam `say`; file di `lang/` menerjemahkannya.
 * Yang belum ada terjemahannya tampil dalam bahasa Inggris. Hanya file bahasa pemain yang diunduh, sebelum apa pun tampil,
 * jadi mengganti bahasa memuat ulang halaman.
 */

const FILES: Partial<Record<Language, () => Promise<{ default: Dictionary }>>> = {
  id: () => import('./lang/id.ts'),
  es: () => import('./lang/es.ts'),
  ja: () => import('./lang/ja.ts'),
  zh: () => import('./lang/zh.ts'),
};

const KEY = 'uh-no:lang';

let current: Language = 'en';
let words: Dictionary = {};

export const language = (): Language => current;

const isLanguage = (code: string | null): code is Language => code !== null && Object.hasOwn(LANGUAGES, code);

/** Bahasa Inggris sampai pemain memilih yang lain. */
export async function loadLanguage(): Promise<void> {
  const saved = localStorage.getItem(KEY);
  const file = isLanguage(saved) && FILES[saved];
  if (!file) return;
  try {
    words = (await file()).default;
    current = document.documentElement.lang = saved;
  } catch {
    // Tanpa filenya, game tetap jalan dalam bahasa Inggris.
  }
}

export function setLanguage(code: Language): void {
  localStorage.setItem(KEY, code);
  location.reload();
}

/**
 * Teks dalam bahasa pemain: say('Your turn!') atau say`${name} drew ${count}.`. Nilai di dalamnya jadi {0}, {1}, dan
 * seterusnya di file bahasa, dan boleh berpindah urutan.
 */
export function say(text: string | TemplateStringsArray, ...values: (string | number)[]): string {
  const key = typeof text === 'string' ? text : text.reduce((line, part, i) => `${line}{${i - 1}}${part}`);
  return (words[key] ?? key).replace(/\{(\d)\}/g, (_, i: string) => String(values[Number(i)]));
}
