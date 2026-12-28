/** Tiap bahasa dengan namanya sendiri. */
export const LANGUAGES = { en: 'English', id: 'Bahasa Indonesia', es: 'Español', ja: '日本語', zh: '简体中文' } as const;
export type Language = keyof typeof LANGUAGES;

/** Teks bahasa Inggris dari kode, dan terjemahannya. */
export type Dictionary = Readonly<Record<string, string>>;
