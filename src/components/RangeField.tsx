import { memo, useId } from 'react';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Classe de cor do valor (ex.: text-go). */
  color?: string;
  format?: (v: number) => string;
  accent?: string;
}

/** Controle deslizante com rótulo associado (acessível por teclado e leitor de tela). */
export const RangeField = memo(function RangeField({ label, value, min, max, step, onChange, color = 'text-chalk', format, accent = 'accent-chalk' }: Props) {
  const id = useId();
  const shown = format ? format(value) : String(value);
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-fog">{label}</span>
        <span className={`num text-[17px] font-bold leading-none ${color}`}>{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`mt-1 w-full h-1.5 ${accent}`}
      />
    </div>
  );
});
