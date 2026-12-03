import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { readStorage, writeStorage } from '../lib/browser';

const PREFIX = 'curumim-bench:';

/**
 * useState que se lembra do valor no navegador do aluno (localStorage).
 * `validate` descarta dados antigos/corrompidos de versões anteriores.
 */
export function usePersistentState<T>(
  key: string,
  initial: T | (() => T),
  validate?: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const fallback = typeof initial === 'function' ? (initial as () => T)() : initial;
    const stored = readStorage<unknown>(PREFIX + key, undefined);
    if (stored === undefined) return fallback;
    if (validate && !validate(stored)) return fallback;
    return stored as T;
  });

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.setTimeout(() => writeStorage(PREFIX + key, value), 150);
    return () => window.clearTimeout(id);
  }, [key, value]);

  return [value, setValue];
}
