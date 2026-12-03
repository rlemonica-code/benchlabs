import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Valor temporário que some sozinho (toasts, "Copiado!", banners),
 * com limpeza correta do timer ao desmontar ou ao trocar o valor.
 */
export function useFlash<T>(defaultMs = 2500) {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback(
    (next: T, ms = defaultMs) => {
      window.clearTimeout(timer.current);
      setValue(next);
      timer.current = window.setTimeout(() => setValue(null), ms);
    },
    [defaultMs],
  );

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    setValue(null);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return [value, show, clear] as const;
}
