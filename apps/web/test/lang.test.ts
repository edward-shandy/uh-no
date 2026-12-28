import { readFileSync, readdirSync } from 'node:fs';
import { parseAst } from 'vite';
import { describe, expect, test } from 'vitest';
import es from '../src/client/lang/es.ts';
import id from '../src/client/lang/id.ts';
import ja from '../src/client/lang/ja.ts';
import { LANGUAGES, type Dictionary, type Language } from '../src/client/lang/languages.ts';
import zh from '../src/client/lang/zh.ts';

const FILES: Record<Exclude<Language, 'en'>, Dictionary> = { id, es, ja, zh };

/** Semua teks yang diberikan ke `say` di dalam kode, dalam bentuk yang dicari `say` di file bahasa. */
function spokenTexts(): string[] {
  const root = `${import.meta.dirname}/../src/client/`;
  const found = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node !== 'object' || node === null) return;
    const { type, callee, tag, quasi, arguments: args } = node as Record<string, any>;
    if (type === 'CallExpression' && callee.name === 'say') {
      if (typeof args[0].value !== 'string') throw new Error('say() butuh teks yang ditulis langsung');
      found.add(args[0].value);
    }
    if (type === 'TaggedTemplateExpression' && tag.name === 'say') {
      found.add(quasi.quasis.map((part: any, i: number) => (i === 0 ? '' : `{${i - 1}}`) + part.value.cooked).join(''));
    }
    Object.values(node).forEach(visit);
  };
  for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(path) || path === 'i18n.ts') continue;
    visit(parseAst(readFileSync(root + path, 'utf8'), { lang: path.endsWith('x') ? 'tsx' : 'ts' }));
  }
  return [...found];
}

const texts = spokenTexts();
const slots = (text: string) => [...new Set(text.match(/\{\d\}/g))].sort().join();

describe('bahasa', () => {
  test('teksnya ketemu', () => expect(texts.length).toBeGreaterThan(150));

  for (const [code, dictionary] of Object.entries(FILES)) {
    const name = LANGUAGES[code as Language];
    test(`${name}: semua teks ada, dan tidak ada yang sudah tidak dipakai`, () => {
      expect(Object.keys(dictionary).toSorted()).toEqual(texts.toSorted());
    });
    test(`${name}: tidak ada nilai yang hilang`, () => {
      expect(Object.entries(dictionary).filter(([text, translation]) => slots(text) !== slots(translation))).toEqual([]);
    });
  }
});
