import { useCallback, useEffect, useState } from 'react';

export type ViewId = 'licoes' | 'bancada' | 'pista' | 'telemetria';

export const VIEWS: { id: ViewId; label: string; short: string }[] = [
  { id: 'licoes', label: 'Lições & Código', short: 'Lições' },
  { id: 'bancada', label: 'Bancada de Circuitos', short: 'Bancada' },
  { id: 'pista', label: 'Pista F1 & PID', short: 'Pista' },
  { id: 'telemetria', label: 'Telemetria', short: 'Telem.' },
];

const isView = (v: string): v is ViewId => VIEWS.some((x) => x.id === v);

const readHash = (fallback: ViewId): ViewId => {
  const h = window.location.hash.replace(/^#\/?/, '');
  return isView(h) ? h : fallback;
};

/**
 * Navegação por hash (#licoes, #bancada, #pista, #telemetria): funciona no GitHub Pages
 * sem configuração de servidor e permite mandar o link direto de uma tela.
 */
export function useHashRoute(fallback: ViewId) {
  const [view, setViewState] = useState<ViewId>(() => readHash(fallback));

  useEffect(() => {
    const onHash = () => setViewState(readHash(fallback));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [fallback]);

  const setView = useCallback((next: ViewId) => {
    if (window.location.hash !== `#${next}`) window.location.hash = next;
    setViewState(next);
  }, []);

  return [view, setView] as const;
}
