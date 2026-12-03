import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Ref que sempre aponta para o valor mais recente.
 * Permite que laços de animação e listeners globais leiam props/estado
 * atuais sem serem recriados a cada render.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * Callback com identidade estável que sempre executa a versão mais recente
 * da função (padrão "useEffectEvent"). Ideal para handlers passados a
 * componentes memoizados: eles não re-renderizam quando o handler muda.
 */
export function useEvent<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useLatest(fn);
  return useCallback((...args: A) => ref.current(...args), [ref]);
}
