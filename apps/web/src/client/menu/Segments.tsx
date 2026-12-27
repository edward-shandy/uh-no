import { useId } from 'react';

/** Pilih satu dari beberapa yang berjajar. */
export function Segments<T extends string>({ label, options, value, textOf, onChange }: {
  label: string;
  options: readonly T[];
  value: T;
  textOf: (option: T) => string;
  onChange: (option: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="segments">
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option}>
          <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} onClick={() => option === value && onChange(option)} />
          <span>{textOf(option)}</span>
        </label>
      ))}
    </fieldset>
  );
}
