import { FOUR_COLORS } from '../cardArt.ts';

/** Kode room sebagai empat kartu. Huruf yang belum diketik jadi kartu kosong. */
export function CodeCards({ code }: { code: string }) {
  return (
    <span className="code-cards" aria-hidden="true">
      {FOUR_COLORS.map((color, i) => (
        <span key={color} className={`${code[i] ? color : 'blank'} ${i === code.length ? 'next' : ''}`}>{code[i]}</span>
      ))}
    </span>
  );
}
