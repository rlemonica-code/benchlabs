import { memo, useId } from 'react';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Classe de cor do valor (ex.: text-emerald-400). */
  color?: string;
  format?: (v: number) => string;
  accent?: string;
}

/** Controle deslizante com rótulo associado (acessível por teclado e leitor de tela). */
export const RangeField = memo(function RangeField({ label, value, min, max, step, onChange, color = 'text-slate-200', format, accent = 'accent-emerald-500' }: Props) {
  const id = useId();
  const shown = format ? format(value) : String(value);
  return (
    <div className="space-y-0.5">
      <label htmlFor={id} className="flex justify-between font-mono text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className={`font-bold ${color}`}>{shown}</span>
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
        className={`w-full ${accent}`}
      />
    </div>
  );
});
