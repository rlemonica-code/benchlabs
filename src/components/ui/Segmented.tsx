import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  title?: string;
  /** Contador ou aviso exibido ao lado do rótulo. */
  badge?: ReactNode;
}

type Tone = 'chalk' | 'go' | 'cobre' | 'roxo' | 'sinal';
const ACTIVE: Record<Tone, string> = {
  chalk: 'bg-chalk text-asfalto',
  go: 'bg-go text-asfalto',
  cobre: 'bg-cobre text-asfalto',
  roxo: 'bg-roxo text-asfalto',
  sinal: 'bg-sinal text-asfalto',
};
const UNDERLINE: Record<Tone, string> = {
  chalk: 'text-chalk after:bg-chalk',
  go: 'text-go after:bg-go',
  cobre: 'text-cobre after:bg-cobre',
  roxo: 'text-roxo after:bg-roxo',
  sinal: 'text-sinal after:bg-sinal',
};

interface Props<T extends string | number> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  label: string;
  /** pill = botões encaixados (rádio); tabs = abas sublinhadas. */
  variant?: 'pill' | 'tabs';
  tone?: Tone;
  size?: 'xs' | 'sm';
  className?: string;
  /** id do painel controlado (só para abas). */
  controls?: string;
  fill?: boolean;
}

/**
 * Grupo de opções exclusivas com navegação por setas (padrão WAI-ARIA):
 * vira um radiogroup (pill) ou um tablist (tabs).
 */
export function Segmented<T extends string | number>({ value, options, onChange, label, variant = 'pill', tone = 'chalk', size = 'sm', className, controls, fill }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const isTabs = variant === 'tabs';
  const idx = options.findIndex((o) => o.value === value);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (idx + dir + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role={isTabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx(
        isTabs ? 'flex border-b border-line-soft' : 'inline-flex items-center gap-0.5 rounded-lg bg-poco p-0.5 ring-1 ring-line-soft',
        fill && 'w-full',
        className,
      )}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el: HTMLButtonElement | null) => {
              refs.current[i] = el;
            }}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            aria-selected={isTabs ? on : undefined}
            aria-checked={isTabs ? undefined : on}
            aria-controls={isTabs ? controls : undefined}
            tabIndex={on || (idx < 0 && i === 0) ? 0 : -1}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-colors',
              fill && 'flex-1',
              isTabs
                ? cx(
                    'px-2 pt-2 pb-2.5 text-[13px] after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-t',
                    on ? UNDERLINE[tone] : 'text-dim hover:text-fog after:bg-transparent',
                  )
                : cx(size === 'xs' ? 'h-6 px-2 text-[11px] rounded-md' : 'h-7 px-2.5 text-xs rounded-md', on ? ACTIVE[tone] : 'text-fog hover:text-chalk hover:bg-raised'),
            )}
          >
            {o.icon}
            {o.label}
            {o.badge}
          </button>
        );
      })}
    </div>
  );
}
