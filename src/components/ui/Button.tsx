import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'go' | 'stop' | 'warn' | 'primary' | 'outline' | 'ghost' | 'cobre' | 'roxo' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'icon';

const VARIANT: Record<ButtonVariant, string> = {
  go: 'bg-go text-asfalto hover:brightness-110 shadow-[inset_0_-2px_0_rgb(0_0_0/0.25)]',
  stop: 'bg-zebra text-white hover:brightness-110 shadow-[inset_0_-2px_0_rgb(0_0_0/0.25)]',
  warn: 'bg-sinal text-asfalto hover:brightness-105 shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]',
  primary: 'bg-chalk text-asfalto hover:bg-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)]',
  cobre: 'bg-cobre text-asfalto hover:brightness-110 shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]',
  roxo: 'bg-roxo text-asfalto hover:brightness-110 shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]',
  outline: 'bg-raised/60 text-chalk border border-line hover:bg-raised hover:border-fog/40',
  ghost: 'text-fog hover:text-chalk hover:bg-raised/70',
  danger: 'text-fog hover:text-white hover:bg-zebra/80',
};

const SIZE: Record<ButtonSize, string> = {
  xs: 'h-7 px-2 text-[11px] gap-1 rounded-md',
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  icon: 'h-8 w-8 justify-center rounded-md',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Ocupa a largura toda do contêiner. */
  block?: boolean;
}

/** Botão da interface: as cores seguem o significado (verde = largar, zebra = parar…). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'outline', size = 'sm', icon, block, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'inline-flex items-center font-semibold whitespace-nowrap transition-[background-color,color,filter,border-color] duration-150 disabled:opacity-35 disabled:pointer-events-none select-none',
        VARIANT[variant],
        SIZE[size],
        block && 'w-full justify-center',
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});
