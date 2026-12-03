import { useId, type ReactNode } from 'react';
import { cx } from './cx';

interface PanelProps {
  title?: ReactNode;
  icon?: ReactNode;
  /** Botões ou contadores à direita do título. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** flat = sem moldura (dentro de colunas que já têm fundo). */
  variant?: 'box' | 'flat' | 'inset';
}

/** Bloco com título no estilo da equipe (Saira Condensed) e corpo. */
export function Panel({ title, icon, actions, children, className, bodyClassName, variant = 'box' }: PanelProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={cx(
        variant === 'box' && 'rounded-xl bg-box ring-1 ring-line-soft',
        variant === 'inset' && 'rounded-lg bg-poco ring-1 ring-line-soft',
        className,
      )}
    >
      {(title || actions) && (
        <header className={cx('flex items-center justify-between gap-2', variant === 'flat' ? 'pb-2' : 'px-4 pt-3.5 pb-2')}>
          {title && (
            <h2 id={id} className="font-display text-[17px] font-bold leading-tight text-chalk flex items-center gap-2">
              {icon}
              {title}
            </h2>
          )}
          {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={cx(variant === 'flat' ? '' : 'px-4 pb-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Número grande + legenda (placar). */
export function Stat({ value, label, tone = 'text-chalk', className }: { value: ReactNode; label: ReactNode; tone?: string; className?: string }) {
  return (
    <div className={cx('rounded-lg bg-poco px-3 py-2 ring-1 ring-line-soft', className)}>
      <div className={cx('num text-2xl font-bold leading-none', tone)}>{value}</div>
      <div className="mt-1 text-[11px] text-dim">{label}</div>
    </div>
  );
}

/** Barra de progresso acessível. */
export function Progress({ value, max, label, tone = 'bg-go', className }: { value: number; max: number; label: string; tone?: string; className?: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cx('h-1.5 rounded-full bg-line/60 overflow-hidden', className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={cx('h-full rounded-full transition-[width] duration-300', tone)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Faixa de zebra (meio-fio da pista) — elemento de identidade, decorativo. */
export function Kerb({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('zebra h-1', className)} />;
}
